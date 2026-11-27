pub mod constants;
pub mod error;
pub mod events;
pub mod instructions;
pub mod math;
pub mod state;
pub mod vault;

use anchor_lang::prelude::*;

pub use constants::*;
pub use error::*;
pub use instructions::*;
pub use state::*;

declare_id!("BgpN4BDbJAvGU3oarDD77JuZ91MLbSXgVxifgpsfERm8");

#[program]
pub mod showup {
    use super::*;

    pub fn initialize_config(
        ctx: Context<InitializeConfig>,
        fee_bps: u16,
        min_reputation_deposit: u64,
    ) -> Result<()> {
        instructions::initialize_config::handle_initialize_config(
            ctx,
            fee_bps,
            min_reputation_deposit,
        )
    }

    pub fn update_config(
        ctx: Context<UpdateConfig>,
        fee_bps: Option<u16>,
        min_reputation_deposit: Option<u64>,
        new_admin: Option<Pubkey>,
    ) -> Result<()> {
        instructions::update_config::handle_update_config(
            ctx,
            fee_bps,
            min_reputation_deposit,
            new_admin,
        )
    }

    pub fn set_host_verified(
        ctx: Context<SetHostVerified>,
        host: Pubkey,
        verified: bool,
    ) -> Result<()> {
        instructions::set_host_verified::handle_set_host_verified(ctx, host, verified)
    }

    pub fn create_event(
        ctx: Context<CreateEvent>,
        event_id: u64,
        args: CreateEventArgs,
    ) -> Result<()> {
        instructions::create_event::handle_create_event(ctx, event_id, args)
    }

    pub fn set_scanner_key(ctx: Context<SetScannerKey>, new_key: Pubkey) -> Result<()> {
        instructions::set_scanner_key::handle_set_scanner_key(ctx, new_key)
    }

    pub fn register(ctx: Context<Register>, ticket_pubkey: Pubkey) -> Result<()> {
        instructions::register::handle_register(ctx, ticket_pubkey)
    }

    pub fn update_ticket_key(
        ctx: Context<UpdateTicketKey>,
        new_ticket_pubkey: Pubkey,
    ) -> Result<()> {
        instructions::update_ticket_key::handle_update_ticket_key(ctx, new_ticket_pubkey)
    }

    pub fn check_in(ctx: Context<CheckIn>) -> Result<()> {
        instructions::check_in::handle_check_in(ctx)
    }

    pub fn cancel_registration(ctx: Context<CancelRegistration>) -> Result<()> {
        instructions::cancel_registration::handle_cancel_registration(ctx)
    }

    pub fn finalize(ctx: Context<Finalize>) -> Result<()> {
        instructions::finalize::handle_finalize(ctx)
    }

    pub fn mark_no_show(ctx: Context<MarkNoShow>) -> Result<()> {
        instructions::mark_no_show::handle_mark_no_show(ctx)
    }

    pub fn claim(ctx: Context<Claim>) -> Result<()> {
        instructions::claim::handle_claim(ctx)
    }

    pub fn cancel_event(ctx: Context<CancelEvent>) -> Result<()> {
        instructions::cancel_event::handle_cancel_event(ctx)
    }

    pub fn close_event(ctx: Context<CloseEvent>) -> Result<()> {
        instructions::close_event::handle_close_event(ctx)
    }
}
