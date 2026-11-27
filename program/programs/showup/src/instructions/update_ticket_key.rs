use anchor_lang::prelude::*;

use crate::{
    error::ShowUpError,
    state::{Event, EventStatus, RegStatus, Registration},
};

#[derive(Accounts)]
pub struct UpdateTicketKey<'info> {
    pub attendee: Signer<'info>,
    pub event: Account<'info, Event>,
    #[account(
        mut,
        has_one = attendee @ ShowUpError::Unauthorized,
        has_one = event @ ShowUpError::NotRegistered
    )]
    pub registration: Account<'info, Registration>,
}

/// Re-binds the ticket key, e.g. on a new device with a wallet that signs differently.
pub fn handle_update_ticket_key(
    ctx: Context<UpdateTicketKey>,
    new_ticket_pubkey: Pubkey,
) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let event = &ctx.accounts.event;
    require!(event.status == EventStatus::Open, ShowUpError::EventNotOpen);
    require!(now <= event.checkin_close_ts, ShowUpError::CheckInClosed);
    let registration = &mut ctx.accounts.registration;
    require!(
        registration.status == RegStatus::Registered,
        ShowUpError::NotRegistered
    );
    registration.ticket_pubkey = new_ticket_pubkey;
    Ok(())
}
