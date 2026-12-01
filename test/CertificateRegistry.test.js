const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("CertificateRegistry", function () {
  let registry, owner, institution, otherInstitution, outsider;

  beforeEach(async function () {
    [owner, institution, otherInstitution, outsider] = await ethers.getSigners();

    const CertificateRegistry = await ethers.getContractFactory("CertificateRegistry");
    registry = await CertificateRegistry.deploy();
    await registry.waitForDeployment();
  });

  describe("Deployment", function () {
    it("sets the deployer as owner", async function () {
      expect(await registry.owner()).to.equal(owner.address);
    });
  });

  describe("Institution management", function () {
    it("lets the owner authorize an institution", async function () {
      await expect(registry.authorizeInstitution(institution.address, "Example University"))
        .to.emit(registry, "InstitutionAuthorized")
        .withArgs(institution.address, "Example University");

      expect(await registry.authorizedInstitutions(institution.address)).to.equal(true);
      expect(await registry.institutionNames(institution.address)).to.equal("Example University");
    });

    it("rejects authorization attempts from a non-owner", async function () {
      await expect(
        registry.connect(institution).authorizeInstitution(otherInstitution.address, "Fake U")
      ).to.be.revertedWith("CertificateRegistry: caller is not the owner");
    });

    it("lets the owner revoke an institution's authorization", async function () {
      await registry.authorizeInstitution(institution.address, "Example University");
      await expect(registry.revokeInstitution(institution.address))
        .to.emit(registry, "InstitutionRevoked")
        .withArgs(institution.address);

      expect(await registry.authorizedInstitutions(institution.address)).to.equal(false);
    });
  });

  describe("Certificate issuance", function () {
    beforeEach(async function () {
      await registry.authorizeInstitution(institution.address, "Example University");
    });

    it("allows an authorized institution to issue a certificate", async function () {
      const tx = await registry
        .connect(institution)
        .issueCertificate("Jane Doe", "STU-001", "B.Sc. Computer Science", "Example University");
      await expect(tx).to.emit(registry, "CertificateIssued");
      expect(await registry.totalCertificates()).to.equal(1n);
    });

    it("rejects issuance from an address that is not an authorized institution", async function () {
      await expect(
        registry
          .connect(outsider)
          .issueCertificate("Jane Doe", "STU-001", "B.Sc. Computer Science", "Example University")
      ).to.be.revertedWith("CertificateRegistry: caller is not an authorized institution");
    });

    it("rejects issuance from a de-authorized institution", async function () {
      await registry.revokeInstitution(institution.address);
      await expect(
        registry
          .connect(institution)
          .issueCertificate("Jane Doe", "STU-001", "B.Sc. Computer Science", "Example University")
      ).to.be.revertedWith("CertificateRegistry: caller is not an authorized institution");
    });
  });

  describe("Certificate verification", function () {
    let certificateId;

    beforeEach(async function () {
      await registry.authorizeInstitution(institution.address, "Example University");
      const tx = await registry
        .connect(institution)
        .issueCertificate("Jane Doe", "STU-001", "B.Sc. Computer Science", "Example University");
      const receipt = await tx.wait();
      const parsed = receipt.logs
        .map((log) => {
          try {
            return registry.interface.parseLog(log);
          } catch {
            return null;
          }
        })
        .find((e) => e && e.name === "CertificateIssued");
      certificateId = parsed.args.certificateId;
    });

    it("lets anyone verify a valid certificate", async function () {
      const result = await registry.connect(outsider).verifyCertificate(certificateId);
      expect(result.valid).to.equal(true);
      expect(result.studentName).to.equal("Jane Doe");
      expect(result.studentId).to.equal("STU-001");
      expect(result.courseName).to.equal("B.Sc. Computer Science");
      expect(result.institutionName).to.equal("Example University");
      expect(result.issuer).to.equal(institution.address);
    });

    it("reverts when verifying a nonexistent certificate", async function () {
      await expect(registry.verifyCertificate(ethers.ZeroHash)).to.be.revertedWith(
        "CertificateRegistry: certificate does not exist"
      );
    });

    it("marks a certificate invalid after the issuing institution revokes it", async function () {
      await registry.connect(institution).revokeCertificate(certificateId);
      const result = await registry.verifyCertificate(certificateId);
      expect(result.valid).to.equal(false);
    });

    it("lets the platform owner revoke a certificate issued by any institution", async function () {
      await registry.connect(owner).revokeCertificate(certificateId);
      const result = await registry.verifyCertificate(certificateId);
      expect(result.valid).to.equal(false);
    });

    it("rejects revocation from an unrelated address", async function () {
      await expect(
        registry.connect(outsider).revokeCertificate(certificateId)
      ).to.be.revertedWith("CertificateRegistry: not authorized to revoke this certificate");
    });
  });

  describe("Certificate listing", function () {
    it("tracks total certificate count and allows lookup by index", async function () {
      await registry.authorizeInstitution(institution.address, "Example University");
      await registry
        .connect(institution)
        .issueCertificate("Jane Doe", "STU-001", "B.Sc. Computer Science", "Example University");
      await registry
        .connect(institution)
        .issueCertificate("John Smith", "STU-002", "B.Sc. Information Technology", "Example University");

      expect(await registry.totalCertificates()).to.equal(2n);
      const firstId = await registry.getCertificateIdAt(0);
      const secondId = await registry.getCertificateIdAt(1);
      expect(firstId).to.not.equal(secondId);
    });
  });
});
