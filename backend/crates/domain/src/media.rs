use thiserror::Error;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AllowedFileKind {
    Jpeg,
    Png,
    Webp,
    Avif,
    Pdf,
}

impl AllowedFileKind {
    pub fn mime_type(self) -> &'static str {
        match self {
            Self::Jpeg => "image/jpeg",
            Self::Png => "image/png",
            Self::Webp => "image/webp",
            Self::Avif => "image/avif",
            Self::Pdf => "application/pdf",
        }
    }

    pub fn extension(self) -> &'static str {
        match self {
            Self::Jpeg => "jpg",
            Self::Png => "png",
            Self::Webp => "webp",
            Self::Avif => "avif",
            Self::Pdf => "pdf",
        }
    }

    pub fn is_image(self) -> bool {
        !matches!(self, Self::Pdf)
    }
}

#[derive(Debug, Error, PartialEq, Eq)]
pub enum FileValidationError {
    #[error("file is empty")]
    Empty,
    #[error("file exceeds maximum allowed size")]
    TooLarge,
    #[error("unsupported or unsafe file signature")]
    UnsupportedType,
    #[error("image dimensions exceed safe limits")]
    DecompressionRisk,
}

/// Validates actual binary magic bytes (never trusts client Content-Type or filename extension).
/// Explicitly rejects SVG, HTML, scripts, PE/ELF executables, and archives.
pub fn sniff_file_type(
    bytes: &[u8],
    max_bytes: usize,
    allow_pdf: bool,
) -> Result<AllowedFileKind, FileValidationError> {
    if bytes.is_empty() {
        return Err(FileValidationError::Empty);
    }
    if bytes.len() > max_bytes {
        return Err(FileValidationError::TooLarge);
    }

    // Reject SVG/XML/HTML/script prefixes defensively.
    let head_len = bytes.len().min(64);
    let head = String::from_utf8_lossy(&bytes[..head_len])
        .trim_start()
        .to_ascii_lowercase();
    if head.starts_with("<svg")
        || head.starts_with("<?xml")
        || head.starts_with("<!doctype")
        || head.starts_with("<html")
        || head.starts_with("<script")
    {
        return Err(FileValidationError::UnsupportedType);
    }

    // Reject PE / ELF / Mach-O executables.
    if bytes.starts_with(b"MZ")
        || bytes.starts_with(b"\x7FELF")
        || bytes.starts_with(b"\xFE\xED\xFA")
        || bytes.starts_with(b"\xCF\xFA\xED\xFE")
    {
        return Err(FileValidationError::UnsupportedType);
    }

    // JPEG: FF D8 FF
    if bytes.len() >= 3 && bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF {
        return Ok(AllowedFileKind::Jpeg);
    }

    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if bytes.len() >= 24 && bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        // Basic decompression-bomb guard using IHDR width/height.
        let width = u32::from_be_bytes([bytes[16], bytes[17], bytes[18], bytes[19]]);
        let height = u32::from_be_bytes([bytes[20], bytes[21], bytes[22], bytes[23]]);
        if width == 0 || height == 0 || width > 12_000 || height > 12_000 {
            return Err(FileValidationError::DecompressionRisk);
        }
        return Ok(AllowedFileKind::Png);
    }

    // WebP: RIFF....WEBP
    if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        return Ok(AllowedFileKind::Webp);
    }

    // AVIF: ISO BMFF ....ftypavif / ftypavis
    if bytes.len() >= 12
        && &bytes[4..8] == b"ftyp"
        && (&bytes[8..12] == b"avif" || &bytes[8..12] == b"avis")
    {
        return Ok(AllowedFileKind::Avif);
    }

    // PDF (only for private verification docs / redacted invoices when explicitly allowed)
    if allow_pdf && bytes.len() >= 5 && bytes.starts_with(b"%PDF-") {
        return Ok(AllowedFileKind::Pdf);
    }

    Err(FileValidationError::UnsupportedType)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_svg_and_executables() {
        assert_eq!(
            sniff_file_type(b"<svg onload=alert(1)>", 1024, false),
            Err(FileValidationError::UnsupportedType)
        );
        assert_eq!(
            sniff_file_type(b"MZ\x90\x00executable", 1024, true),
            Err(FileValidationError::UnsupportedType)
        );
        assert_eq!(
            sniff_file_type(b"\x7FELFbinary", 1024, true),
            Err(FileValidationError::UnsupportedType)
        );
        assert_eq!(
            sniff_file_type(b"%PDF-1.7 test", 1024, false),
            Err(FileValidationError::UnsupportedType)
        );
        assert_eq!(
            sniff_file_type(b"%PDF-1.7 test", 1024, true),
            Ok(AllowedFileKind::Pdf)
        );
    }

    #[test]
    fn accepts_valid_jpeg_and_guards_png_dimensions() {
        assert_eq!(
            sniff_file_type(b"\xFF\xD8\xFF\xE0jpeg", 1024, false),
            Ok(AllowedFileKind::Jpeg)
        );
        let mut bomb_png = b"\x89PNG\r\n\x1a\n\x00\x00\x00\x0dIHDR".to_vec();
        bomb_png.extend_from_slice(&50_000u32.to_be_bytes());
        bomb_png.extend_from_slice(&50_000u32.to_be_bytes());
        assert_eq!(
            sniff_file_type(&bomb_png, 1024, false),
            Err(FileValidationError::DecompressionRisk)
        );
    }
}
