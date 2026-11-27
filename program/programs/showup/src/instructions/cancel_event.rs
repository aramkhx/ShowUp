use anchor_lang::prelude::*;

use crate::{
    error::ShowUpError,
    state::{Event, EventStatus},
};

#[derive(Accounts)]
pub struct CancelEvent<'info> {
    pub host: Signer<'info>,
    #[account(mut, has_one = host @ ShowUpError::Unauthorized)]
    pub event: Account<'info, Event>,
}

/// Cancels before the start. Everyone then claims a full refund; no fee, no band change.
pub fn handle_cancel_event(ctx: Context<CancelEvent>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let event = &mut ctx.accounts.event;
    require!(event.status == EventStatus::Open, ShowUpError::EventNotOpen);
    require!(now < event.start_ts, ShowUpError::EventStarted);
    event.status = EventStatus::Cancelled;
    Ok(())
}
