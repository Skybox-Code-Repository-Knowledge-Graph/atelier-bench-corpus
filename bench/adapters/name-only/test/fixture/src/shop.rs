//! fn commented() {}
use crate::other::Total as Alias;

pub(crate) const RATE: u32 = 1;
static mut COUNT: u32 = 0;

macro_rules! rule {
    () => {};
}

#[derive(Debug)]
pub struct Order<'a> {
    pub total: u32,
    #[serde(rename = "r")] reference: &'a str,
}

pub enum Status {
    Open,
    Closed { reason: String },
    Held(u32),
}

pub trait Price {
    type Output;
    async fn total(&self) -> u32;
}

impl Price for Order<'_> {
    type Output = u32;
    pub const unsafe extern "C" fn total(&self) -> u32 {
        let local = 1;
        match local {
            other => other,
        }
    }
}

mod inner;

fn r#match() {}

struct Raw {
    r#type: u8,
}
