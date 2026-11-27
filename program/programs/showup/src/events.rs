//! Emitted to the transaction log. The app's indexer rebuilds history from these
//! after the on-chain accounts are closed.

use anchor_lang::prelude::*;

#[event]
pub struct EventFinalized {
    pub event: Pubkey,
    pub fee: u64,
    pub distributable: u64,
    pub attended_count: u32,
    pub registered_count: u32,
}

#[event]
pub struct Claimed {
    pub event: Pubkey,
    pub attendee: Pubkey,
    pub deposit: u64,
    /// Total sent to the attendee (deposit + share, or the refunded deposit).
    pub payout: u64,
    /// True for refunds (cancelled event, or nobody attended).
    pub refund: bool,
}

#[event]
pub struct NoShowMarked {
    pub event: Pubkey,
    pub attendee: Pubkey,
    pub deposit: u64,
    /// True when the no-show was recorded on the attendee's profile.
    pub reputation: bool,
}
