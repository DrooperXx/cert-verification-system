const hre = require("hardhat");

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  console.log("Deploying CertificateRegistry with account:", deployer.address);

  const CertificateRegistry = await hre.ethers.getContractFactory("CertificateRegistry");
  const registry = await CertificateRegistry.deploy();
  await registry.waitForDeployment();

  const address = await registry.getAddress();
  console.log("CertificateRegistry deployed to:", address);

  // Optional: authorize the deployer itself as a test institution so you can
  // immediately try issuing a certificate from the same account.
  const tx = await registry.authorizeInstitution(deployer.address, "Demo University");
  await tx.wait();
  console.log("Authorized", deployer.address, "as a demo institution ('Demo University')");

  console.log("\nNext steps:");
  console.log("1. Copy this contract address into frontend/index.html (CONTRACT_ADDRESS).");
  console.log("2. Copy the ABI from artifacts/contracts/CertificateRegistry.sol/CertificateRegistry.json into frontend/index.html (CONTRACT_ABI).");
  console.log("3. Open frontend/index.html in a browser with MetaMask connected to this network.");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
