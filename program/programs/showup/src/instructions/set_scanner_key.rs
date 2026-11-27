use anchor_lang::prelude::*;

use crate::{
    error::ShowUpError,
    state::{Event, EventStatus},
};

#[derive(Accounts)]
pub struct SetScannerKey<'info> {
    pub host: Signer<'info>,
    #[account(mut, has_one = host @ ShowUpError::Unauthorized)]
    pub event: Account<'info, Event>,
}

/// Lets the host point check-in at a door phone's key after the event exists.
pub fn handle_set_scanner_key(ctx: Context<SetScannerKey>, new_key: Pubkey) -> Result<()> {
    let event = &mut ctx.accounts.event;
    require!(event.status == EventStatus::Open, ShowUpError::EventNotOpen);
    event.scanner_key = new_key;
    Ok(())
}
