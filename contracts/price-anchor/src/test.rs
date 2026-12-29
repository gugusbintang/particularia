use super::*;
use soroban_sdk::testutils::{storage::Persistent, Events};

const TICK: u64 = 1_798_515_000;
const XLM: Symbol = symbol_short!("XLM");

#[contract]
struct MockOracle;

#[contractimpl]
impl MockOracle {
    pub fn set(env: Env, data: Option<PriceData>) {
        env.storage().instance().set(&0u32, &data);
    }

    pub fn price(env: Env, _asset: Asset, _timestamp: u64) -> Option<PriceData> {
        env.storage().instance().get(&0u32).unwrap()
    }
}

fn setup(env: &Env, price: i128) -> (PriceAnchorClient<'_>, MockOracleClient<'_>) {
    let oracle = MockOracleClient::new(env, &env.register(MockOracle, ()));
    oracle.set(&Some(PriceData {
        price,
        timestamp: TICK,
    }));
    let anchor = PriceAnchorClient::new(env, &env.register(PriceAnchor, (&oracle.address,)));
    (anchor, oracle)
}

#[test]
fn stores_oracle_price_with_max_ttl() {
    let env = Env::default();
    let (anchor, oracle) = setup(&env, 11);

    assert_eq!(anchor.get(&XLM, &TICK), None);
    let data = anchor.anchor(&XLM, &TICK);
    assert!(!env.events().all().events().is_empty());

    assert_eq!(data.price, 11);
    assert_eq!(anchor.get(&XLM, &TICK), Some(data));
    assert_eq!(anchor.oracle(), oracle.address);
    env.as_contract(&anchor.address, || {
        let ttl = env
            .storage()
            .persistent()
            .get_ttl(&DataKey::Price(XLM, TICK));
        assert_eq!(ttl, env.storage().max_ttl());
    });
}

#[test]
fn second_call_keeps_first_price() {
    let env = Env::default();
    let (anchor, oracle) = setup(&env, 11);
    let first = anchor.anchor(&XLM, &TICK);

    oracle.set(&Some(PriceData {
        price: 99,
        timestamp: TICK,
    }));

    assert_eq!(anchor.anchor(&XLM, &TICK), first);
    assert_eq!(anchor.get(&XLM, &TICK), Some(first));
}

#[test]
fn rejects_unknown_asset_and_unaligned_time() {
    let env = Env::default();
    let (anchor, _) = setup(&env, 11);

    assert_eq!(
        anchor.try_anchor(&symbol_short!("BTC"), &TICK),
        Err(Ok(Error::UnsupportedAsset))
    );
    assert_eq!(
        anchor.try_anchor(&XLM, &(TICK + 1)),
        Err(Ok(Error::InvalidTimestamp))
    );
}

#[test]
fn rejects_missing_mismatched_or_zero_price() {
    let env = Env::default();
    let (anchor, oracle) = setup(&env, 0);
    let unavailable = Err(Ok(Error::PriceUnavailable));

    assert_eq!(anchor.try_anchor(&XLM, &TICK), unavailable);
    oracle.set(&None);
    assert_eq!(anchor.try_anchor(&XLM, &TICK), unavailable);
    oracle.set(&Some(PriceData {
        price: 11,
        timestamp: TICK - 300,
    }));
    assert_eq!(anchor.try_anchor(&XLM, &TICK), unavailable);
    assert_eq!(anchor.get(&XLM, &TICK), None);
}
