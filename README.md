# Student Certificate Verification System

A Solidity registry for issuing, verifying, and revoking student certificates on an Ethereum-compatible network. The browser demo uses ethers.js and MetaMask. The project uses Hardhat to compile, deploy, and test the contract.

## Who can do what

| Role | Permissions |
| --- | --- |
| Contract owner | Authorize or remove institutions, revoke any certificate, and transfer contract ownership. The deploying account starts as the owner. |
| Authorized institution | Issue certificates. The original issuing address can revoke its own certificates, even if the owner later removes its authorization. |
| Anyone | Look up a certificate by ID or browse issued IDs with the contract. These read-only calls require an RPC connection and have no transaction fee. |

A successful lookup returns the status, student name and ID, course, institution name, issue timestamp, and issuer address. A revoked certificate stays readable with a false validity flag. A lookup for an unknown ID reverts. Removing an institution's authorization stops future issuance from that address and leaves its existing certificates unchanged.

## Project layout

| Path | Purpose |
| --- | --- |
| `contracts/CertificateRegistry.sol` | Registry, permissions, certificate records, and events |
| `scripts/deploy.js` | Deploys the registry and authorizes the deployer as Demo University |
| `test/CertificateRegistry.test.js` | Hardhat tests for the registry |
| `frontend/index.html` | Browser UI for authorization, issuance, and verification |
| `hardhat.config.js` | Solidity 0.8.24 compiler settings and local network configuration |

## Run locally

Use Node.js 22 or 24 and npm. The commands below run from the project root.

```bash
npm ci
npm run compile
npm test
```

Start the local Hardhat blockchain in one terminal and keep it running.

```bash
npm run node
```

Deploy from a second terminal. Keep the contract address printed by the deploy script.

```bash
npm run deploy:local
```

### Try the browser demo

1. Set `CONTRACT_ADDRESS` in `frontend/index.html` to the address printed by deployment. The file already contains the ABI entries used by the page.
2. Run `npx http-server frontend -p 8080` and open <http://localhost:8080>. The page loads ethers.js from a CDN, so the browser needs internet access.
3. In MetaMask, select or add the Hardhat network. Use RPC URL `http://127.0.0.1:8545`, chain ID `1337`, and currency symbol `ETH`. Import the deployer's test account using the matching private key printed by the local node. Use that key only on the local network.
4. Click **Connect MetaMask**. Under **Issue a Certificate**, enter fictional information such as **Casey Example**, **DEMO-001**, **Computer Science**, and **Demo University**. Submit the transaction and copy the certificate ID from the success message.
5. Paste the ID into **Verify a Certificate** and click **Verify**. A certificate ID is `0x` followed by 64 hexadecimal characters. The verifier needs a provider on the same chain as the contract. For this local demo, select the Hardhat network in MetaMask. You can skip **Connect MetaMask** when you only want to verify.

The owner can give another wallet permission to issue certificates through **Admin: Authorize an Institution**. If the local node restarts, deploy again, check the address in the frontend, and issue a fresh certificate.

### Try the contract from the terminal

Open a Hardhat console while the local node is running.

```bash
npx hardhat console --network localhost
```

Replace the address string below with the deployed contract address. The console uses the first local signer by default, which is the deployer in this walkthrough. Run one line at a time.

```js
const registry = await ethers.getContractAt("CertificateRegistry", "YOUR_DEPLOYED_CONTRACT_ADDRESS")
const tx = await registry.issueCertificate("Taylor Example", "DEMO-002", "Computer Science", "Demo University")
const receipt = await tx.wait()
const issued = receipt.logs.find((log) => log.fragment?.name === "CertificateIssued")
const certificateId = issued.args.certificateId
(await registry.verifyCertificate(certificateId)).valid
await (await registry.revokeCertificate(certificateId)).wait()
(await registry.verifyCertificate(certificateId)).valid
```

The first lookup returns `true`. After revocation, it returns `false`. Revocation, ownership transfer, and institution removal are contract operations available from the console.

## Contract reference

| Operation | What it does |
| --- | --- |
| `authorizeInstitution(address, string)` | Gives an address issuing permission and stores an institution display name. |
| `revokeInstitution(address)` | Removes an address's permission to issue. |
| `issueCertificate(string, string, string, string)` | Stores a certificate and emits `CertificateIssued`. Read the new ID from that event in the transaction receipt. |
| `verifyCertificate(bytes32)` | Returns the certificate status and details. |
| `revokeCertificate(bytes32)` | Marks a certificate invalid and emits `CertificateRevoked`. |
| `totalCertificates()` and `getCertificateIdAt(uint256)` | Count and retrieve issued IDs, including revoked certificates. Indexing starts at zero. |
| `transferOwnership(address)` | Assigns contract administration to a new address. |

## Data and deployment

Use fictional student records in this demo. The registry stores certificate details in plaintext, and anyone can enumerate the IDs. Revocation preserves the record and its details. The issuing wallet address is recorded by the contract, while the institution name on a certificate is a label supplied by the issuer.

The included configuration targets the local Hardhat network. This project is intended for learning and has no production security audit.
