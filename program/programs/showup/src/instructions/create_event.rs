use anchor_lang::prelude::*;
use anchor_spl::token::{Mint, Token, TokenAccount};

use crate::{
    constants::*,
    error::ShowUpError,
    state::{Config, Event, EventStatus, HostProfile},
};

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug)]
pub struct CreateEventArgs {
    pub base_deposit: u64,
    pub capacity: u32,
    pub start_ts: i64,
    pub cancel_deadline: i64,
    pub checkin_close_ts: i64,
    pub scanner_key: Pubkey,
}

#[derive(Accounts)]
#[instruction(event_id: u64)]
pub struct CreateEvent<'info> {
    #[account(mut)]
    pub host: Signer<'info>,
    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Account<'info, Config>,
    /// Created if missing (unverified); the host pays.
    #[account(
        init_if_needed,
        payer = host,
        space = 8 + HostProfile::INIT_SPACE,
        seeds = [HOST_SEED, host.key().as_ref()],
        bump
    )]
    pub host_profile: Account<'info, HostProfile>,
    #[account(
        init,
        payer = host,
        space = 8 + Event::INIT_SPACE,
        seeds = [EVENT_SEED, host.key().as_ref(), &event_id.to_le_bytes()],
        bump
    )]
    pub event: Account<'info, Event>,
    #[account(address = config.treasury_mint @ ShowUpError::WrongMint)]
    pub mint: Account<'info, Mint>,
    /// Holds every deposit. Its authority is the Event PDA, so only program logic moves funds.
    #[account(
        init,
        payer = host,
        seeds = [VAULT_SEED, event.key().as_ref()],
        bump,
        token::mint = mint,
        token::authority = event,
        token::token_program = token_program
    )]
    pub vault: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

pub fn handle_create_event(
    ctx: Context<CreateEvent>,
    event_id: u64,
    args: CreateEventArgs,
) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    require!(args.base_deposit > 0, ShowUpError::InvalidDeposit);
    require!(args.capacity > 0, ShowUpError::InvalidCapacity);
    require!(
        now < args.cancel_deadline
            && args.cancel_deadline <= args.start_ts
            && args.start_ts < args.checkin_close_ts,
        ShowUpError::InvalidTimes
    );

    let host_key = ctx.accounts.host.key();
    let host_profile = &mut ctx.accounts.host_profile;
    if host_profile.host == Pubkey::default() {
        host_profile.host = host_key;
        host_profile.verified = false;
        host_profile.bump = ctx.bumps.host_profile;
    }

    // Snapshots: later config or verification changes never affect this event.
    let reputation_eligible =
        host_profile.verified && args.base_deposit >= ctx.accounts.config.min_reputation_deposit;

    let event = &mut ctx.accounts.event;
    event.set_inner(Event {
        host: host_key,
        event_id,
        scanner_key: args.scanner_key,
        mint: ctx.accounts.mint.key(),
        base_deposit: args.base_deposit,
        capacity: args.capacity,
        registered_count: 0,
        start_ts: args.start_ts,
        cancel_deadline: args.cancel_deadline,
        checkin_close_ts: args.checkin_close_ts,
        total_deposits: 0,
        attended_count: 0,
        attended_deposits: 0,
        fee_taken: 0,
        distributable: 0,
        resolved_count: 0,
        reputation_eligible,
        fee_bps: ctx.accounts.config.fee_bps,
        status: EventStatus::Open,
        bump: ctx.bumps.event,
        vault_bump: ctx.bumps.vault,
    });
    Ok(())
}
