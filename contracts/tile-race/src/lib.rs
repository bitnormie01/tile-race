#![no_std]
//! Tile Race: a studio pays a render provider only for tiles of one frame
//! revision that have not been accepted before.
//!
//! A job fixes the parties, token, price per tile, grid size, frame hash and
//! revision. The provider records each delivery as a bit mask; the studio
//! approves it, and the transfer covers only the bits not yet set in the job's
//! coverage mask. Money moves straight from studio to provider: the contract
//! holds no funds, has no admin and cannot be upgraded.

mod storage;
mod types;

use soroban_sdk::{Address, BytesN, Env, contract, contractimpl, token::TokenClient};
pub use types::{Batch, BatchApproved, BatchSubmitted, Error, Job, JobCreated, Quote};

pub const MAX_TILES: u32 = 64;

#[contract]
pub struct TileRace;

#[contractimpl]
impl TileRace {
    /// Opens a job and returns its id. The studio signs; `token` is the Stellar
    /// Asset Contract payments are made in.
    #[allow(clippy::too_many_arguments)]
    pub fn create_job(
        env: Env,
        studio: Address,
        provider: Address,
        token: Address,
        rate: i128,
        tiles: u32,
        frame: BytesN<32>,
        revision: u32,
    ) -> Result<u64, Error> {
        studio.require_auth();
        if !(1..=MAX_TILES).contains(&tiles) {
            return Err(Error::BadTileCount);
        }
        if rate <= 0 {
            return Err(Error::BadRate);
        }
        // every later amount is at most this product
        rate.checked_mul(tiles.into()).ok_or(Error::RateOverflow)?;

        let id = storage::next_job_id(&env);
        storage::set_job(
            &env,
            id,
            &Job {
                studio: studio.clone(),
                provider: provider.clone(),
                token: token.clone(),
                rate,
                tiles,
                frame: frame.clone(),
                revision,
                covered: 0,
                batches: 0,
                paid: 0,
                created: env.ledger().sequence(),
            },
        );
        JobCreated {
            job: id,
            studio,
            provider,
            token,
            rate,
            tiles,
            frame,
            revision,
        }
        .publish(&env);
        Ok(id)
    }

    /// Records a delivery and returns its number, counted from 1. The provider
    /// signs. Nothing is paid until the studio approves it.
    pub fn submit_batch(env: Env, job: u64, mask: u64, digest: BytesN<32>) -> Result<u32, Error> {
        let mut state = storage::job(&env, job)?;
        state.provider.require_auth();
        if mask == 0 {
            return Err(Error::EmptyMask);
        }
        if mask & !grid_mask(state.tiles) != 0 {
            return Err(Error::MaskOutOfRange);
        }

        state.batches += 1;
        let n = state.batches;
        storage::set_job(&env, job, &state);
        storage::set_batch(
            &env,
            job,
            n,
            &Batch {
                mask,
                digest: digest.clone(),
                approved: false,
                new_mask: 0,
                paid: 0,
                submitted_ledger: env.ledger().sequence(),
                approved_ledger: 0,
            },
        );
        BatchSubmitted {
            job,
            batch: n,
            mask,
            digest,
        }
        .publish(&env);
        Ok(n)
    }

    /// Accepts batch `batch` and pays `rate` for each tile it is first to cover.
    /// The studio signs. `max_pay` is the amount the studio was shown.
    ///
    /// Approving again, or approving a batch that adds nothing, pays 0. If the
    /// transfer fails the whole call reverts, so coverage is unchanged.
    pub fn approve_batch(env: Env, job: u64, batch: u32, max_pay: i128) -> Result<i128, Error> {
        let mut state = storage::job(&env, job)?;
        state.studio.require_auth();
        let mut record = storage::batch(&env, job, batch)?;

        let quote = quote_for(&state, &record)?;
        if quote.amount > max_pay {
            return Err(Error::PayExceedsMax);
        }

        if !record.approved {
            state.covered |= record.mask;
            state.paid = state
                .paid
                .checked_add(quote.amount)
                .ok_or(Error::RateOverflow)?;
            record.approved = true;
            record.new_mask = quote.new_mask;
            record.paid = quote.amount;
            record.approved_ledger = env.ledger().sequence();
            storage::set_job(&env, job, &state);
            storage::set_batch(&env, job, batch, &record);
        }
        if quote.amount > 0 {
            TokenClient::new(&env, &state.token).transfer(
                &state.studio,
                &state.provider,
                &quote.amount,
            );
        }
        BatchApproved {
            job,
            batch,
            new_mask: quote.new_mask,
            amount: quote.amount,
        }
        .publish(&env);
        Ok(quote.amount)
    }

    pub fn job(env: Env, id: u64) -> Result<Job, Error> {
        storage::job(&env, id)
    }

    pub fn batch(env: Env, job: u64, n: u32) -> Result<Batch, Error> {
        storage::batch(&env, job, n)
    }

    /// What `approve_batch` would pay right now.
    pub fn quote(env: Env, job: u64, n: u32) -> Result<Quote, Error> {
        quote_for(&storage::job(&env, job)?, &storage::batch(&env, job, n)?)
    }
}

/// The bits that name a tile in a grid of `tiles` (1..=64).
fn grid_mask(tiles: u32) -> u64 {
    u64::MAX >> (MAX_TILES - tiles)
}

fn quote_for(job: &Job, batch: &Batch) -> Result<Quote, Error> {
    let new_mask = batch.mask & !job.covered;
    let amount = job
        .rate
        .checked_mul(new_mask.count_ones().into())
        .ok_or(Error::RateOverflow)?;
    Ok(Quote { new_mask, amount })
}

#[cfg(test)]
mod test;
