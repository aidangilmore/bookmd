use aes::Aes256;
use fpe::ff1::{FlexibleNumeralString, FF1};
use rustler::NifResult;
use std::sync::OnceLock;

const U32_MAX: u64 = 4_294_967_295;
const U64_MAX: u128 = 18_446_744_073_709_551_615;

fn load_key() -> Vec<u8> {
    let key_path =
        std::env::var("FPE_KEY_FILE").unwrap_or_else(|_| "priv/fpe/key.bin".to_string());

    std::fs::read(&key_path).unwrap_or_else(|_| {
        vec![
            0xAB, 0xCD, 0xEF, 0x01, 0x23, 0x45, 0x67, 0x89, 0x98, 0x76, 0x54, 0x32, 0x10, 0xFE,
            0xDC, 0xBA, 0xDE, 0xAD, 0xBE, 0xEF, 0xCA, 0xFE, 0xBA, 0xBE, 0xF0, 0x0D, 0xBA, 0xBE,
            0x12, 0x34, 0x56, 0x78,
        ]
    })
}

fn get_ff1() -> &'static FF1<Aes256> {
    // Both u32 and u64 use radix 10, just different lengths.
    // The same FF1 instance works for any numeral string length >= minimum.
    static FF1_INSTANCE: OnceLock<FF1<Aes256>> = OnceLock::new();
    FF1_INSTANCE.get_or_init(|| {
        let key = load_key();
        FF1::<Aes256>::new(&key, 10).expect("FF1 init with radix 10 failed")
    })
}

fn to_digits(value: u128, num_digits: usize) -> Vec<u16> {
    let mut digits = vec![0u16; num_digits];
    let mut remaining = value;
    for i in (0..num_digits).rev() {
        digits[i] = (remaining % 10) as u16;
        remaining /= 10;
    }
    digits
}

fn from_digits(digits: &[u16]) -> u128 {
    digits.iter().fold(0u128, |acc, &d| acc * 10 + d as u128)
}

fn encrypt_ff1(ff1: &FF1<Aes256>, value: u128, num_digits: usize, max_value: u128) -> u128 {
    let mut current = value;
    loop {
        let digits = to_digits(current, num_digits);
        let input = FlexibleNumeralString::from(digits);
        let encrypted = ff1.encrypt(&[], &input).expect("FF1 encrypt failed");
        let output: Vec<u16> = encrypted.into();
        let result = from_digits(&output);
        if result <= max_value {
            return result;
        }
        current = result;
    }
}

fn decrypt_ff1(
    ff1: &FF1<Aes256>,
    value: u128,
    num_digits: usize,
    max_value: u128,
) -> Result<u128, String> {
    let mut current = value;
    loop {
        let digits = to_digits(current, num_digits);
        let input = FlexibleNumeralString::from(digits);
        let decrypted = ff1
            .decrypt(&[], &input)
            .map_err(|e| format!("FF1 decrypt failed: {}", e))?;
        let output: Vec<u16> = decrypted.into();
        let result = from_digits(&output);
        if result <= max_value {
            return Ok(result);
        }
        current = result;
    }
}

#[rustler::nif]
fn encrypt_u32(value: u32) -> NifResult<u64> {
    let ff1 = get_ff1();
    let result = encrypt_ff1(ff1, value as u128, 10, U32_MAX as u128);
    Ok(result as u64)
}

#[rustler::nif]
fn decrypt_u32(value: u64) -> NifResult<Result<u32, String>> {
    let ff1 = get_ff1();
    match decrypt_ff1(ff1, value as u128, 10, U32_MAX as u128) {
        Ok(result) => Ok(Ok(result as u32)),
        Err(e) => Ok(Err(e)),
    }
}

#[rustler::nif]
fn encrypt_u64(value: u64) -> NifResult<u64> {
    let ff1 = get_ff1();
    let result = encrypt_ff1(ff1, value as u128, 20, U64_MAX);
    Ok(result as u64)
}

#[rustler::nif]
fn decrypt_u64(value: u64) -> NifResult<Result<u64, String>> {
    let ff1 = get_ff1();
    match decrypt_ff1(ff1, value as u128, 20, U64_MAX) {
        Ok(result) => Ok(Ok(result as u64)),
        Err(e) => Ok(Err(e)),
    }
}

rustler::init!("Elixir.BookMD.FPENative");
