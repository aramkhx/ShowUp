use anchor_lang::prelude::*;
use anchor_spl::token::{Mint, Token, TokenAccount};

use crate::{
    constants::*,
    error::ShowUpError,
    state::{Event, EventStatus, RegStatus, Registration},
    vault::pay_from_vault,
};

#[derive(Accounts)]
pub struct CancelRegistration<'info> {
    #[account(mut)]
    pub attendee: Signer<'info>,
    #[account(mut)]
    pub event: Account<'info, Event>,
    #[account(address = event.mint @ ShowUpError::WrongMint)]
    pub mint: Account<'info, Mint>,
    #[account(
        mut,
        seeds = [VAULT_SEED, event.key().as_ref()],
        bump = event.vault_bump
    )]
    pub vault: Account<'info, TokenAccount>,
    #[account(mut, token::mint = mint, token::authority = attendee)]
    pub attendee_token: Account<'info, TokenAccount>,
    /// Closed; rent goes back to the attendee.
    #[account(
        mut,
        close = attendee,
        has_one = attendee @ ShowUpError::Unauthorized,
        has_one = event @ ShowUpError::NotRegistered
    )]
    pub registration: Account<'info, Registration>,
    pub token_program: Program<'info, Token>,
}

/// Full refund before the cancel deadline. The band doesn't change.
pub fn handle_cancel_registration(ctx: Context<CancelRegistration>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let event = &ctx.accounts.event;
    require!(event.status == EventStatus::Open, ShowUpError::EventNotOpen);
    require!(
        now < event.cancel_deadline,
        ShowUpError::CancelDeadlinePassed
    );
    let registration = &ctx.accounts.registration;
    require!(
        registration.status == RegStatus::Registered,
        ShowUpError::NotRegistered
    );
    let deposit = registration.deposit;

    pay_from_vault(
        &ctx.accounts.token_program,
        &ctx.accounts.event,
        &ctx.accounts.vault,
        &ctx.accounts.mint,
        ctx.accounts.attendee_token.to_account_info(),
        deposit,
    )?;

    let event = &mut ctx.accounts.event;
    event.registered_count = event
        .registered_count
        .checked_sub(1)
        .ok_or(ShowUpError::MathOverflow)?;
    event.total_deposits = event
        .total_deposits
        .checked_sub(deposit)
        .ok_or(ShowUpError::MathOverflow)?;
    Ok(())
}
