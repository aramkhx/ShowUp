use anchor_lang::prelude::*;

/// Hard cap on the protocol fee: 10% of no-show deposits, never more.
#[constant]
pub const MAX_FEE_BPS: u16 = 1000;

pub const BPS_DENOMINATOR: u64 = 10_000;

/// Check-in opens this many seconds before the event starts.
#[constant]
pub const CHECKIN_OPENS_BEFORE_START_SECS: i64 = 7200;

#[constant]
pub const CONFIG_SEED: &[u8] = b"config";
#[constant]
pub const HOST_SEED: &[u8] = b"host";
#[constant]
pub const EVENT_SEED: &[u8] = b"event";
#[constant]
pub const VAULT_SEED: &[u8] = b"vault";
#[constant]
pub const REG_SEED: &[u8] = b"reg";
#[constant]
pub const PROFILE_SEED: &[u8] = b"profile";
