# CipherLab

[![CI](https://github.com/abdulrehmanh1678-hub/cipherlab/actions/workflows/ci.yml/badge.svg)](https://github.com/abdulrehmanh1678-hub/cipherlab/actions/workflows/ci.yml)
![TypeScript strict](https://img.shields.io/badge/TypeScript-strict-1f4fd8)
![Runtime dependencies: only fonts](https://img.shields.io/badge/runtime%20deps-fonts%20only-12151c)
![License: MIT](https://img.shields.io/badge/license-MIT-c4122f)

An interactive cryptography lab that runs in your browser. Step through eleven topics from the Caesar cipher to AES, RSA and SHA-256, see every intermediate value, then break the ones that can be broken.

**Live site:** https://abdulrehmanh1678-hub.github.io/cipherlab/

![The CipherLab home page, encrypting a typed message letter by letter](docs/home.png)

> [!WARNING]
> **For learning only.** These ciphers are written to be read, not to protect anything. They leak timing information, use tiny keys and have had no security review. For real data, use Web Crypto or a maintained library.

## The labs

| Lab | See it work | Break it |
| --- | --- | --- |
| **Caesar** | A cipher wheel and the sum for each letter | All 26 shifts ranked by distance from English |
| **Substitution** | Keyword alphabets | Letter frequencies, a board for your own guesses, and a hill-climbing solver that reads the message in seconds |
| **Vigenère** | The key under the message, and the Vigenère square | Kasiski examination, index of coincidence, then each column as a Caesar cipher |
| **Playfair** | The 5 × 5 square, with the rule for each pair | |
| **Transposition** | Rail fence and columnar grids | How to recognise one from its letter counts |
| **XOR and the one-time pad** | Bit by bit | Two messages with the same pad: XORed pictures and crib dragging |
| **AES** | All 128, 192 and 256-bit rounds, with the sum behind any byte you pick | Flip one bit and watch it spread |
| **Block modes** | A picture in ECB, CBC and CTR, and the chain of blocks | Repeated blocks in ECB, and what one flipped bit does in each mode |
| **RSA** | Key generation with the extended Euclidean algorithm, encryption, decryption and signing | Factoring a small n, and why padding matters |
| **Diffie-Hellman** | Alice, Bob and what Eve can hear | Brute-force discrete logs, and a man in the middle |
| **Hashing** | SHA-256 padding, all 64 rounds and HMAC | The avalanche effect, and birthday collisions on shortened hashes |
| **Practice** | 24 kinds of exam-style question with new numbers each time and full working | Printable worksheets with an answer key |

Every lab keeps its settings in the address, so a link such as `#/aes?step=4&byte=5` opens on exactly that byte.

<p>
  <img src="docs/aes.png" alt="AES round 1, MixColumns, showing which four bytes make up the chosen byte" width="49%" />
  <img src="docs/modes.png" alt="A lighthouse picture encrypted in ECB mode, with its outline still visible" width="49%" />
</p>
<p>
  <img src="docs/substitution.png" alt="The hill-climbing solver after reading a substitution cipher" width="49%" />
  <img src="docs/rsa-dark.png" alt="RSA key generation in the dark theme" width="49%" />
</p>

The colours follow a real convention. Security engineers separate *red* signals, which carry readable text, from *black* ones, which are encrypted. Here red is always readable, blue is key, and solid blocks (black, or white in the dark theme) are encrypted.

## How it is checked

The ciphers are written from scratch, so they are tested against published vectors and against OpenSSL (through Node's `crypto` module):

| Algorithm | Published vectors | Also compared with OpenSSL |
| --- | --- | --- |
| AES-128, 192, 256 | FIPS 197 Appendices A.1, B and C, including the round 1 states of C.1 | |
| ECB, CBC, CTR | NIST SP 800-38A, AES-128 | 270 random messages, all key sizes, both directions |
| SHA-256 | FIPS 180-4 examples, including a million letter a | Every message length from 0 to 200 bytes |
| HMAC-SHA256 | RFC 4231 cases 1, 2 and 6 | Keys from 0 to 126 bytes |
| RSA | The p = 61, q = 53 textbook example | A 2048-bit public key operation without padding |
| Diffie-Hellman | The p = 23, g = 5 textbook example | The 2048-bit group 14 from RFC 3526 |
| Classical ciphers | Well-known worked examples of each | |

Constants aren't pasted in either. The AES S-box is computed from inverses in GF(2⁸), and the SHA-256 constants from the roots of primes, and both are then compared with the standards.

Each kind of practice question has a second check that works the answer out from the wording of the question alone. CI also opens every page in Chrome at three widths and fails on console errors or sideways scrolling.

## Run it

Needs Node 22.22 or newer.

```bash
git clone https://github.com/abdulrehmanh1678-hub/cipherlab.git
cd cipherlab
npm install
npm run dev
```

| Command | Does |
| --- | --- |
| `npm test` | Runs every test |
| `npm run coverage` | Tests, with a coverage report and minimum levels |
| `npm run lint` | ESLint with the strict TypeScript rules |
| `npm run build` | Type-checks and builds the site into `dist/` |
| `npm run screenshots` | Opens every lab in headless Chrome and retakes the pictures above |

## How it is built

TypeScript and Vite, with no framework. The code is split so that the cryptography never touches the page:

```
src/
  crypto/     the ciphers, hashes and number theory, as pure functions that also return their working
  analysis/   letter statistics and the attacks: Vigenère, substitution, collisions, crib dragging
  practice/   question and worksheet generator, seeded so a worksheet can be repeated
  labs/       one file per lab
  ui/         element builder, inputs, charts, the letter tape and settings in the address
tests/        vectors, property checks, attacks on real text, and the pages in jsdom
```

The substitution solver scores guesses with three-letter statistics from nine public-domain novels (*Pride and Prejudice*, *Sherlock Holmes*, *A Tale of Two Cities*, *Frankenstein*, *The Time Machine*, *The War of the Worlds*, *Moby-Dick*, *Great Expectations* and *Dracula*). Only the counts are in the repo, packed into 17 KB. `scripts/build-language-model.mjs` rebuilds them from any folder of text files.

The built page has a strict content security policy, loads nothing from other sites and sends nothing anywhere. Your practice score stays in your browser.

### Put it on GitHub Pages

CI has a deploy job that runs on public repos. In the repo, open **Settings > Pages** and set **Source** to **GitHub Actions**, then push or re-run the workflow. The build uses relative paths, so it also works from any other static host.

## License

[MIT](LICENSE). The fonts, Schibsted Grotesk and Martian Mono, are under the SIL Open Font License.
