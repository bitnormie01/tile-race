//! Persistent records. Every access on a write path pushes the entry's expiry
//! out, so a job stays readable for a month after it was last touched.

use soroban_sdk::{Env, contracttype};

use crate::types::{Batch, Error, Job};

const DAY: u32 = 17_280; // ledgers at 5 s
const TTL: u32 = 30 * DAY;
const THRESHOLD: u32 = TTL - DAY;

#[contracttype]
pub enum Key {
    /// Jobs created so far; also the last id handed out.
    Jobs,
    Job(u64),
    Batch(u64, u32),
}

pub fn next_job_id(env: &Env) -> u64 {
    let id = env.storage().instance().get(&Key::Jobs).unwrap_or(0u64) + 1;
    env.storage().instance().set(&Key::Jobs, &id);
    env.storage().instance().extend_ttl(THRESHOLD, TTL);
    id
}

pub fn job(env: &Env, id: u64) -> Result<Job, Error> {
    env.storage()
        .persistent()
        .get(&Key::Job(id))
        .ok_or(Error::JobNotFound)
}

pub fn set_job(env: &Env, id: u64, job: &Job) {
    set(env, &Key::Job(id), job);
    env.storage().instance().extend_ttl(THRESHOLD, TTL);
}

pub fn batch(env: &Env, job: u64, n: u32) -> Result<Batch, Error> {
    env.storage()
        .persistent()
        .get(&Key::Batch(job, n))
        .ok_or(Error::BatchNotFound)
}

pub fn set_batch(env: &Env, job: u64, n: u32, batch: &Batch) {
    set(env, &Key::Batch(job, n), batch);
}

fn set<V: soroban_sdk::IntoVal<Env, soroban_sdk::Val>>(env: &Env, key: &Key, value: &V) {
    env.storage().persistent().set(key, value);
    env.storage().persistent().extend_ttl(key, THRESHOLD, TTL);
}
