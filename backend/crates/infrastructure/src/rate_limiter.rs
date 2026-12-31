use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

/// Bounded sliding-window rate limiter for single-node local/dev deployments.
/// Production multi-instance deployments configure Redis behind the same key semantics.
#[derive(Clone, Default)]
pub struct InMemoryRateLimiter {
    buckets: Arc<Mutex<HashMap<String, Vec<Instant>>>>,
    max_keys: usize,
}

impl InMemoryRateLimiter {
    pub fn new() -> Self {
        Self {
            buckets: Arc::new(Mutex::new(HashMap::new())),
            max_keys: 20_000,
        }
    }

    pub fn check_and_record(&self, key: &str, limit: u32, window: Duration) -> bool {
        let now = Instant::now();
        let Ok(mut map) = self.buckets.lock() else {
            return true;
        };
        if map.len() >= self.max_keys {
            map.retain(|_, hits| hits.iter().any(|t| now.duration_since(*t) < window));
        }
        let hits = map.entry(key.to_string()).or_default();
        hits.retain(|t| now.duration_since(*t) < window);
        if hits.len() as u32 >= limit {
            return false;
        }
        hits.push(now);
        true
    }
}
