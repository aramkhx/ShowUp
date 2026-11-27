use anchor_lang::prelude::*;

/// Global settings. PDA ["config"].
#[account]
#[derive(InitSpace)]
pub struct Config {
    pub admin: Pubkey,
    /// Token account that receives the protocol fee and rounding dust.
    pub treasury: Pubkey,
    pub treasury_mint: Pubkey,
    pub fee_bps: u16,
    /// Events with a smaller base deposit never change reputation.
    pub min_reputation_deposit: u64,
    pub bump: u8,
}

/// PDA ["host", host]. Only verified hosts' events count toward reputation.
#[account]
#[derive(InitSpace)]
pub struct HostProfile {
    pub host: Pubkey,
    pub verified: bool,
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug, InitSpace)]
pub enum EventStatus {
    Open,
    Finalized,
    Cancelled,
}

/// PDA ["event", host, event_id (u64 LE)].
#[account]
#[derive(InitSpace)]
pub struct Event {
    pub host: Pubkey,
    pub event_id: u64,
    /// Key allowed to check people in besides the host (the door phone).
    pub scanner_key: Pubkey,
    pub mint: Pubkey,
    pub base_deposit: u64,
    pub capacity: u32,
    pub registered_count: u32,
    pub start_ts: i64,
    pub cancel_deadline: i64,
    pub checkin_close_ts: i64,
    pub total_deposits: u64,
    pub attended_count: u32,
    pub attended_deposits: u64,
    pub fee_taken: u64,
    pub distributable: u64,
    pub resolved_count: u32,
    /// Snapshot at creation: host verified AND base_deposit >= min_reputation_deposit.
    pub reputation_eligible: bool,
    /// Snapshot of Config.fee_bps at creation, so the fee shown at RSVP is the fee charged.
    pub fee_bps: u16,
    pub status: EventStatus,
    pub bump: u8,
    pub vault_bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug, InitSpace)]
pub enum RegStatus {
    Registered,
    Attended,
}

/// PDA ["reg", event, attendee].
#[account]
#[derive(InitSpace)]
pub struct Registration {
    pub attendee: Pubkey,
    /// Stored so the app can list an event's RSVPs with one memcmp filter.
    pub event: Pubkey,
    pub deposit: u64,
    /// Public half of the ticket key that signs the rotating QR code.
    pub ticket_pubkey: Pubkey,
    pub status: RegStatus,
    /// Unix time of check-in, 0 until checked in.
    pub checked_in_at: i64,
    pub bump: u8,
}

/// PDA ["profile", user]. The wallet's reliability record.
#[account]
#[derive(InitSpace)]
pub struct UserProfile {
    pub user: Pubkey,
    pub attended: u32,
    pub no_shows: u32,
    pub created_at: i64,
    pub bump: u8,
}
