use std::future::Future;
use std::pin::Pin;

use fightfor_domain::{Currency, DomainResult, Paise};

pub type BoxFuture<'a, T> = Pin<Box<dyn Future<Output = T> + Send + 'a>>;

#[derive(Debug, Clone)]
pub struct CreatePaymentOrderRequest {
    pub donation_id: uuid::Uuid,
    pub reference_code: String,
    pub amount: Paise,
    pub currency: Currency,
    pub idempotency_key: String,
}

#[derive(Debug, Clone)]
pub struct CreatePaymentOrderResult {
    pub provider: String,
    pub mode: String,
    pub provider_order_id: String,
    pub checkout_key_id: String,
}

pub trait PaymentProvider: Send + Sync {
    fn provider_name(&self) -> &'static str;
    fn mode(&self) -> &'static str;
    fn create_order<'a>(
        &'a self,
        req: CreatePaymentOrderRequest,
    ) -> BoxFuture<'a, DomainResult<CreatePaymentOrderResult>>;
    fn verify_webhook_signature(&self, raw_body: &[u8], signature: &str) -> bool;
}

#[derive(Debug, Clone)]
pub struct EmailMessage {
    pub to: String,
    pub subject: String,
    pub text_body: String,
    pub idempotency_key: String,
}

pub trait EmailProvider: Send + Sync {
    fn send<'a>(&'a self, msg: EmailMessage) -> BoxFuture<'a, DomainResult<String>>;
}

#[derive(Debug, Clone)]
pub struct StoredObject {
    pub key: String,
    pub size_bytes: usize,
    pub sha256_hex: String,
    pub mime_type: String,
    pub public_path: Option<String>,
}

pub trait ObjectStorage: Send + Sync {
    fn store_public<'a>(
        &'a self,
        key: &'a str,
        bytes: &'a [u8],
        mime_type: &'a str,
    ) -> BoxFuture<'a, DomainResult<StoredObject>>;
    fn store_private<'a>(
        &'a self,
        key: &'a str,
        bytes: &'a [u8],
        mime_type: &'a str,
    ) -> BoxFuture<'a, DomainResult<StoredObject>>;
    fn read_private<'a>(&'a self, key: &'a str) -> BoxFuture<'a, DomainResult<Vec<u8>>>;
}
