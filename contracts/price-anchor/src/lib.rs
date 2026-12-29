#![no_std]
//! Stores Reflector reference prices beyond the oracle's own retention.
//! Callers choose only the asset and the time; the price is always read from the oracle.

use soroban_sdk::{
    contract, contractclient, contracterror, contractevent, contractimpl, contracttype,
    symbol_short, Address, Env, Symbol,
};

/// Reflector publishes a price every 5 minutes.
const TICK_SECONDS: u64 = 300;

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum Asset {
    Stellar(Address),
    Other(Symbol),
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PriceData {
    pub price: i128,
    pub timestamp: u64,
}

/// The part of the Reflector interface that this contract uses.
#[contractclient(name = "OracleClient")]
pub trait Oracle {
    fn price(env: Env, asset: Asset, timestamp: u64) -> Option<PriceData>;
}

#[contracttype]
enum DataKey {
    Oracle,
    Price(Symbol, u64),
}

#[contracterror]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    UnsupportedAsset = 1,
    InvalidTimestamp = 2,
    PriceUnavailable = 3,
}

#[contractevent]
pub struct Anchored {
    #[topic]
    pub asset: Symbol,
    pub timestamp: u64,
    pub price: i128,
}

#[contract]
pub struct PriceAnchor;

#[contractimpl]
impl PriceAnchor {
    pub fn __constructor(env: Env, oracle: Address) {
        env.storage().instance().set(&DataKey::Oracle, &oracle);
    }

    pub fn anchor(env: Env, asset: Symbol, timestamp: u64) -> Result<PriceData, Error> {
        if !is_supported(&asset) {
            return Err(Error::UnsupportedAsset);
        }
        if timestamp % TICK_SECONDS != 0 {
            return Err(Error::InvalidTimestamp);
        }

        let key = DataKey::Price(asset.clone(), timestamp);
        let storage = env.storage().persistent();
        if let Some(stored) = storage.get(&key) {
            return Ok(stored);
        }

        let data = OracleClient::new(&env, &Self::oracle(env.clone()))
            .price(&Asset::Other(asset.clone()), &timestamp)
            .filter(|data| data.timestamp == timestamp && data.price > 0)
            .ok_or(Error::PriceUnavailable)?;

        let max_ttl = env.storage().max_ttl();
        storage.set(&key, &data);
        storage.extend_ttl(&key, max_ttl, max_ttl);
        env.storage().instance().extend_ttl(max_ttl, max_ttl);
        Anchored {
            asset,
            timestamp,
            price: data.price,
        }
        .publish(&env);
        Ok(data)
    }

    pub fn get(env: Env, asset: Symbol, timestamp: u64) -> Option<PriceData> {
        env.storage()
            .persistent()
            .get(&DataKey::Price(asset, timestamp))
    }

    pub fn oracle(env: Env) -> Address {
        env.storage().instance().get(&DataKey::Oracle).unwrap()
    }
}

fn is_supported(asset: &Symbol) -> bool {
    [
        symbol_short!("XLM"),
        symbol_short!("USDC"),
        symbol_short!("EURC"),
    ]
    .contains(asset)
}

#[cfg(test)]
mod test;
