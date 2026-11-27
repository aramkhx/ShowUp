//! The only ways money leaves a vault. Both sign as the Event PDA, which owns the vault.

use anchor_lang::prelude::*;
use anchor_spl::token::{
    close_account, transfer_checked, CloseAccount, Mint, Token, TokenAccount, TransferChecked,
};

use crate::{constants::EVENT_SEED, state::Event};

/// Transfers `amount` from the event's vault to `to`.
pub fn pay_from_vault<'info>(
    token_program: &Program<'info, Token>,
    event: &Account<'info, Event>,
    vault: &Account<'info, TokenAccount>,
    mint: &Account<'info, Mint>,
    to: AccountInfo<'info>,
    amount: u64,
) -> Result<()> {
    if amount == 0 {
        return Ok(());
    }
    let event_id = event.event_id.to_le_bytes();
    let bump = [event.bump];
    let seeds: &[&[u8]] = &[EVENT_SEED, event.host.as_ref(), &event_id, &bump];
    let signer = &[seeds];
    transfer_checked(
        CpiContext::new_with_signer(
            token_program.key(),
            TransferChecked {
                from: vault.to_account_info(),
                mint: mint.to_account_info(),
                to,
                authority: event.to_account_info(),
            },
            signer,
        ),
        amount,
        mint.decimals,
    )
}

/// Closes the (empty) vault, sending its rent to `destination`.
pub fn close_vault<'info>(
    token_program: &Program<'info, Token>,
    event: &Account<'info, Event>,
    vault: &Account<'info, TokenAccount>,
    destination: AccountInfo<'info>,
) -> Result<()> {
    let event_id = event.event_id.to_le_bytes();
    let bump = [event.bump];
    let seeds: &[&[u8]] = &[EVENT_SEED, event.host.as_ref(), &event_id, &bump];
    let signer = &[seeds];
    close_account(CpiContext::new_with_signer(
        token_program.key(),
        CloseAccount {
            account: vault.to_account_info(),
            destination,
            authority: event.to_account_info(),
        },
        signer,
    ))
}
