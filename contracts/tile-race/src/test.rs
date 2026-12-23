extern crate std;

use super::*;
use soroban_sdk::{
    Address, BytesN, Env, IntoVal,
    testutils::{Address as _, Events as _, Ledger as _, MockAuth, MockAuthInvoke},
    token::{StellarAssetClient, TokenClient},
};

const RATE: i128 = 10;
const FUNDS: i128 = 1_000;

struct Setup {
    env: Env,
    race: TileRaceClient<'static>,
    token: Address,
    studio: Address,
    provider: Address,
}

impl Setup {
    fn new(funds: i128) -> Self {
        let env = Env::default();
        env.mock_all_auths();
        env.ledger().set_sequence_number(1_000);
        let race = TileRaceClient::new(&env, &env.register(TileRace, ()));
        let studio = Address::generate(&env);
        let provider = Address::generate(&env);
        let token = env
            .register_stellar_asset_contract_v2(Address::generate(&env))
            .address();
        StellarAssetClient::new(&env, &token).mint(&studio, &funds);
        Setup {
            env,
            race,
            token,
            studio,
            provider,
        }
    }

    fn hash(&self, byte: u8) -> BytesN<32> {
        BytesN::from_array(&self.env, &[byte; 32])
    }

    fn job(&self, tiles: u32) -> u64 {
        self.race.create_job(
            &self.studio,
            &self.provider,
            &self.token,
            &RATE,
            &tiles,
            &self.hash(1),
            &1,
        )
    }

    fn balance(&self, who: &Address) -> i128 {
        TokenClient::new(&self.env, &self.token).balance(who)
    }
}

/// Mask of the 1-based tiles `from..=to`.
fn tiles(from: u32, to: u32) -> u64 {
    (from..=to).fold(0, |m, t| m | 1u64 << (t - 1))
}

#[test]
fn overlapping_retry_pays_only_new_tiles() {
    let s = Setup::new(FUNDS);
    let job = s.job(12);

    let first = s.race.submit_batch(&job, &tiles(1, 6), &s.hash(2));
    assert_eq!(first, 1);
    assert_eq!(s.race.approve_batch(&job, &first, &(6 * RATE)), 6 * RATE);

    let retry = s.race.submit_batch(&job, &tiles(3, 8), &s.hash(3));
    assert_eq!(
        s.race.quote(&job, &retry),
        Quote {
            new_mask: tiles(7, 8),
            amount: 2 * RATE
        }
    );
    assert_eq!(s.race.approve_batch(&job, &retry, &(2 * RATE)), 2 * RATE);

    assert_eq!(s.balance(&s.provider), 8 * RATE);
    assert_eq!(s.balance(&s.studio), FUNDS - 8 * RATE);
    let state = s.race.job(&job);
    assert_eq!(
        (state.covered, state.paid, state.batches),
        (tiles(1, 8), 8 * RATE, 2)
    );
    let batch = s.race.batch(&job, &retry);
    assert_eq!(
        (batch.approved, batch.new_mask, batch.paid),
        (true, tiles(7, 8), 2 * RATE)
    );
}

#[test]
fn repeat_approval_pays_zero_and_keeps_the_record() {
    let s = Setup::new(FUNDS);
    let job = s.job(12);
    let n = s.race.submit_batch(&job, &tiles(1, 6), &s.hash(2));
    s.race.approve_batch(&job, &n, &(6 * RATE));
    let record = s.race.batch(&job, &n);

    s.env.ledger().set_sequence_number(1_010);
    assert_eq!(s.race.approve_batch(&job, &n, &0), 0);

    assert_eq!(s.balance(&s.provider), 6 * RATE);
    assert_eq!(s.race.job(&job).covered, tiles(1, 6));
    assert_eq!(s.race.batch(&job, &n), record);
}

#[test]
fn fully_covered_batch_pays_zero() {
    let s = Setup::new(FUNDS);
    let job = s.job(12);
    let a = s.race.submit_batch(&job, &tiles(1, 6), &s.hash(2));
    let b = s.race.submit_batch(&job, &tiles(2, 4), &s.hash(3));
    s.race.approve_batch(&job, &a, &(6 * RATE));
    assert_eq!(s.race.approve_batch(&job, &b, &0), 0);
    let batch = s.race.batch(&job, &b);
    assert_eq!((batch.approved, batch.new_mask, batch.paid), (true, 0, 0));
}

#[test]
fn underfunded_studio_keeps_coverage() {
    let s = Setup::new(3 * RATE);
    let job = s.job(12);
    let n = s.race.submit_batch(&job, &tiles(1, 6), &s.hash(2));

    assert!(s.race.try_approve_batch(&job, &n, &(6 * RATE)).is_err());

    let state = s.race.job(&job);
    assert_eq!((state.covered, state.paid), (0, 0));
    assert!(!s.race.batch(&job, &n).approved);
    assert_eq!(s.balance(&s.studio), 3 * RATE);
}

#[test]
fn max_pay_guards_the_studio() {
    let s = Setup::new(FUNDS);
    let job = s.job(12);
    let n = s.race.submit_batch(&job, &tiles(1, 6), &s.hash(2));
    assert_eq!(
        s.race.try_approve_batch(&job, &n, &(6 * RATE - 1)),
        Err(Ok(Error::PayExceedsMax))
    );
    assert_eq!(s.race.job(&job).covered, 0);
    assert_eq!(s.balance(&s.provider), 0);
}

/// Each role may only do its own step: an authorisation by the other party, or
/// by a stranger, is rejected.
#[test]
fn wrong_signer_is_rejected() {
    let s = Setup::new(FUNDS);
    let job = s.job(12);
    let digest = s.hash(2);
    let stranger = Address::generate(&s.env);
    let id = s.race.address.clone();

    for signer in [&s.studio, &stranger] {
        let invoke = MockAuthInvoke {
            contract: &id,
            fn_name: "submit_batch",
            args: (job, tiles(1, 6), digest.clone()).into_val(&s.env),
            sub_invokes: &[],
        };
        s.env.mock_auths(&[MockAuth {
            address: signer,
            invoke: &invoke,
        }]);
        assert!(
            s.race
                .try_submit_batch(&job, &tiles(1, 6), &digest)
                .is_err()
        );
    }
    assert_eq!(s.race.job(&job).batches, 0);

    s.env.mock_all_auths();
    let n = s.race.submit_batch(&job, &tiles(1, 6), &digest);
    for signer in [&s.provider, &stranger] {
        let invoke = MockAuthInvoke {
            contract: &id,
            fn_name: "approve_batch",
            args: (job, n, 6 * RATE).into_val(&s.env),
            sub_invokes: &[],
        };
        s.env.mock_auths(&[MockAuth {
            address: signer,
            invoke: &invoke,
        }]);
        assert!(s.race.try_approve_batch(&job, &n, &(6 * RATE)).is_err());
    }
    assert_eq!(s.race.job(&job).covered, 0);
}

#[test]
fn create_needs_the_studio() {
    let s = Setup::new(FUNDS);
    s.env.mock_auths(&[]);
    let result =
        s.race
            .try_create_job(&s.studio, &s.provider, &s.token, &RATE, &12, &s.hash(1), &1);
    assert!(result.is_err());
}

#[test]
fn bad_masks_are_rejected() {
    let s = Setup::new(FUNDS);
    let job = s.job(12);
    assert_eq!(
        s.race.try_submit_batch(&job, &0, &s.hash(2)),
        Err(Ok(Error::EmptyMask))
    );
    for mask in [1u64 << 12, tiles(12, 13), 1u64 << 63] {
        assert_eq!(
            s.race.try_submit_batch(&job, &mask, &s.hash(2)),
            Err(Ok(Error::MaskOutOfRange))
        );
    }
    assert_eq!(s.race.job(&job).batches, 0);
}

#[test]
fn bad_jobs_are_rejected() {
    let s = Setup::new(FUNDS);
    let try_job = |rate: i128, count: u32| {
        s.race.try_create_job(
            &s.studio,
            &s.provider,
            &s.token,
            &rate,
            &count,
            &s.hash(1),
            &1,
        )
    };
    assert_eq!(try_job(RATE, 0), Err(Ok(Error::BadTileCount)));
    assert_eq!(try_job(RATE, 65), Err(Ok(Error::BadTileCount)));
    assert_eq!(try_job(0, 12), Err(Ok(Error::BadRate)));
    assert_eq!(try_job(-1, 12), Err(Ok(Error::BadRate)));
    assert_eq!(
        try_job(i128::MAX / 64 + 1, 64),
        Err(Ok(Error::RateOverflow))
    );
    assert!(try_job(i128::MAX / 64, 64).is_ok());
}

#[test]
fn all_64_tiles() {
    let s = Setup::new(64 * RATE);
    let job = s.job(64);
    let a = s.race.submit_batch(&job, &(1u64 << 63), &s.hash(2));
    assert_eq!(s.race.approve_batch(&job, &a, &RATE), RATE);
    let b = s.race.submit_batch(&job, &u64::MAX, &s.hash(3));
    assert_eq!(s.race.approve_batch(&job, &b, &(63 * RATE)), 63 * RATE);
    assert_eq!(s.race.job(&job).covered, u64::MAX);
    assert_eq!(s.balance(&s.provider), 64 * RATE);
}

#[test]
fn another_revision_is_a_separate_job() {
    let s = Setup::new(FUNDS);
    let first = s.job(12);
    let second = s
        .race
        .create_job(&s.studio, &s.provider, &s.token, &RATE, &12, &s.hash(1), &2);
    assert_ne!(first, second);
    let a = s.race.submit_batch(&first, &tiles(1, 6), &s.hash(2));
    s.race.approve_batch(&first, &a, &(6 * RATE));
    let b = s.race.submit_batch(&second, &tiles(1, 6), &s.hash(2));
    assert_eq!(s.race.approve_batch(&second, &b, &(6 * RATE)), 6 * RATE);
}

#[test]
fn unknown_ids_are_reported() {
    let s = Setup::new(FUNDS);
    assert_eq!(s.race.try_job(&7), Err(Ok(Error::JobNotFound)));
    assert_eq!(
        s.race.try_submit_batch(&7, &1, &s.hash(2)),
        Err(Ok(Error::JobNotFound))
    );
    let job = s.job(12);
    assert_eq!(s.race.try_batch(&job, &1), Err(Ok(Error::BatchNotFound)));
    assert_eq!(s.race.try_quote(&job, &0), Err(Ok(Error::BatchNotFound)));
    assert_eq!(
        s.race.try_approve_batch(&job, &1, &0),
        Err(Ok(Error::BatchNotFound))
    );
}

#[test]
fn records_ledgers_and_emits_events() {
    let s = Setup::new(FUNDS);
    // only this contract's events: approval also emits the token transfer
    let emitted = || {
        s.env
            .events()
            .all()
            .filter_by_contract(&s.race.address)
            .events()
            .len()
    };
    let job = s.job(12);
    assert_eq!(emitted(), 1);
    assert_eq!(s.race.job(&job).created, 1_000);

    s.env.ledger().set_sequence_number(1_005);
    let n = s.race.submit_batch(&job, &tiles(1, 2), &s.hash(2));
    assert_eq!(emitted(), 1);

    s.env.ledger().set_sequence_number(1_009);
    s.race.approve_batch(&job, &n, &(2 * RATE));
    assert_eq!(emitted(), 1);

    let batch = s.race.batch(&job, &n);
    assert_eq!(
        (batch.submitted_ledger, batch.approved_ledger),
        (1_005, 1_009)
    );
}

#[test]
fn writes_extend_the_record_ttl() {
    let s = Setup::new(FUNDS);
    let job = s.job(12);
    let n = s.race.submit_batch(&job, &tiles(1, 2), &s.hash(2));
    s.env.as_contract(&s.race.address, || {
        use soroban_sdk::testutils::storage::Persistent as _;
        let store = s.env.storage().persistent();
        for key in [storage::Key::Job(job), storage::Key::Batch(job, n)] {
            assert_eq!(store.get_ttl(&key), 30 * 17_280);
        }
    });
    assert_eq!(n, 1);
}
