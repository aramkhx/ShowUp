use anchor_lang::prelude::*;
use anchor_spl::token::{Mint, Token, TokenAccount};

use crate::{
    constants::*,
    error::ShowUpError,
    state::{Config, Event, EventStatus},
    vault::{close_vault, pay_from_vault},
};

#[derive(Accounts)]
pub struct CloseEvent<'info> {
    /// CHECK: the event's host; only receives the rent of the Event and Vault.
    #[account(mut, address = event.host @ ShowUpError::Unauthorized)]
    pub host: UncheckedAccount<'info>,
    #[account(mut, close = host)]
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

/// Anyone, once every RSVP is resolved. Rounding dust goes to the treasury.
pub fn handle_close_event(ctx: Context<CloseEvent>) -> Result<()> {
    let event = &ctx.accounts.event;
    require!(
        matches!(
            event.status,
            EventStatus::Finalized | EventStatus::Cancelled
        ),
        ShowUpError::EventNotFinalized
    );
    require!(
        event.resolved_count == event.registered_count,
        ShowUpError::Unresolved
    );

    let dust = ctx.accounts.vault.amount;
    pay_from_vault(
        &ctx.accounts.token_program,
        &ctx.accounts.event,
        &ctx.accounts.vault,
        &ctx.accounts.mint,
        ctx.accounts.treasury.to_account_info(),
        dust,
    )?;
    close_vault(
        &ctx.accounts.token_program,
        &ctx.accounts.event,
        &ctx.accounts.vault,
        ctx.accounts.host.to_account_info(),
    )?;
    Ok(())
}
