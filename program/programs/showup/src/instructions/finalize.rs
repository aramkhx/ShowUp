use anchor_lang::prelude::*;
use anchor_spl::token::{Mint, Token, TokenAccount};

use crate::{
    constants::*,
    error::ShowUpError,
    events::EventFinalized,
    math::split_forfeit,
    state::{Config, Event, EventStatus},
    vault::pay_from_vault,
};

#[derive(Accounts)]
pub struct Finalize<'info> {
    #[account(mut)]
    pub event: Account<'info, Event>,
    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Account<'info, Config>,
    #[account(mut, address = config.treasury @ ShowUpError::Unauthorized)]
    pub treasury: Account<'info, TokenAccount>,
    #[account(address = event.mint @ ShowUpError::WrongMint)]
    pub mint: Account<'info, Mint>,
    #[account(
        mut,
        seeds = [VAULT_SEED, event.key().as_ref()],
        bump = event.vault_bump
    )]
    pub vault: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}

/// Anyone can finalize once check-in has closed. Locks in the fee and the bonus pool.
pub fn handle_finalize(ctx: Context<Finalize>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let event = &ctx.accounts.event;
    require!(event.status == EventStatus::Open, ShowUpError::EventNotOpen);
    require!(now > event.checkin_close_ts, ShowUpError::CheckInStillOpen);

    // No fee when nobody attended: everyone gets a full refund.
    let (fee, distributable) = if event.attended_count > 0 {
        // The fee snapshotted at creation, never the current config value.
        split_forfeit(event.total_deposits, event.attended_deposits, event.fee_bps)?
    } else {
        (0, 0)
    };

    pay_from_vault(
        &ctx.accounts.token_program,
        &ctx.accounts.event,
        &ctx.accounts.vault,
        &ctx.accounts.mint,
        ctx.accounts.treasury.to_account_info(),
        fee,
    )?;

    let event_key = ctx.accounts.event.key();
    let event = &mut ctx.accounts.event;
    event.fee_taken = fee;
    event.distributable = distributable;
    event.status = EventStatus::Finalized;

    emit!(EventFinalized {
        event: event_key,
        fee,
        distributable,
        attended_count: event.attended_count,
        registered_count: event.registered_count,
    });
    Ok(())
}
