// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title CertificateRegistry
/// @notice Issues and verifies student certificates on-chain.
///         Only the contract owner (platform admin) can authorize institutions,
///         and only authorized institutions can issue certificates.
contract CertificateRegistry {
    address public owner;

    struct Certificate {
        string studentName;
        string studentId;
        string courseName;
        string institutionName;
        uint256 issueDate;      // unix timestamp
        address issuer;         // wallet address of the institution that issued it
        bool isValid;           // false once revoked
        bool exists;            // true once a certificate has been written to this id
    }

    // certificateId => Certificate
    mapping(bytes32 => Certificate) private certificates;

    // institution wallet address => authorized to issue certificates
    mapping(address => bool) public authorizedInstitutions;

    // institution wallet address => display name (for UI convenience)
    mapping(address => string) public institutionNames;

    // keep a running list of all certificate IDs so the frontend can list them
    bytes32[] private certificateIds;

    event InstitutionAuthorized(address indexed institution, string name);
    event InstitutionRevoked(address indexed institution);
    event CertificateIssued(
        bytes32 indexed certificateId,
        address indexed issuer,
        string studentId,
        string courseName,
        uint256 issueDate
    );
    event CertificateRevoked(bytes32 indexed certificateId, address indexed revokedBy);

    modifier onlyOwner() {
        require(msg.sender == owner, "CertificateRegistry: caller is not the owner");
        _;
    }

    modifier onlyAuthorizedInstitution() {
        require(
            authorizedInstitutions[msg.sender],
            "CertificateRegistry: caller is not an authorized institution"
        );
        _;
    }

    constructor() {
        owner = msg.sender;
    }

    /// @notice Transfer platform ownership to a new admin address.
    function transferOwnership(address newOwner) external onlyOwner {
        require(newOwner != address(0), "CertificateRegistry: new owner is the zero address");
        owner = newOwner;
    }

    /// @notice Authorize an institution's wallet address to issue certificates.
    function authorizeInstitution(address institution, string calldata name) external onlyOwner {
        require(institution != address(0), "CertificateRegistry: zero address");
        authorizedInstitutions[institution] = true;
        institutionNames[institution] = name;
        emit InstitutionAuthorized(institution, name);
    }

    /// @notice Revoke an institution's ability to issue new certificates.
    ///         Certificates it already issued are unaffected (still verifiable)
    ///         unless individually revoked with revokeCertificate.
    function revokeInstitution(address institution) external onlyOwner {
        authorizedInstitutions[institution] = false;
        emit InstitutionRevoked(institution);
    }

    /// @notice Issue a new certificate. Only callable by an authorized institution.
    /// @param studentName Full name of the student.
    /// @param studentId Institution's internal student ID / roll number.
    /// @param courseName Name of the course / degree.
    /// @param institutionName Human-readable institution name (stored with the cert).
    /// @return certificateId The unique ID of the newly issued certificate.
    function issueCertificate(
        string calldata studentName,
        string calldata studentId,
        string calldata courseName,
        string calldata institutionName
    ) external onlyAuthorizedInstitution returns (bytes32 certificateId) {
        certificateId = keccak256(
            abi.encodePacked(studentId, courseName, msg.sender, block.timestamp, certificateIds.length)
        );

        require(!certificates[certificateId].exists, "CertificateRegistry: certificate ID collision");

        certificates[certificateId] = Certificate({
            studentName: studentName,
            studentId: studentId,
            courseName: courseName,
            institutionName: institutionName,
            issueDate: block.timestamp,
            issuer: msg.sender,
            isValid: true,
            exists: true
        });

        certificateIds.push(certificateId);

        emit CertificateIssued(certificateId, msg.sender, studentId, courseName, block.timestamp);
    }

    /// @notice Revoke a previously issued certificate (e.g. fraud, correction).
    ///         Callable by the issuing institution or the platform owner.
    function revokeCertificate(bytes32 certificateId) external {
        Certificate storage cert = certificates[certificateId];
        require(cert.exists, "CertificateRegistry: certificate does not exist");
        require(
            msg.sender == cert.issuer || msg.sender == owner,
            "CertificateRegistry: not authorized to revoke this certificate"
        );
        cert.isValid = false;
        emit CertificateRevoked(certificateId, msg.sender);
    }

    /// @notice Verify a certificate by its ID. Anyone can call this — no gas-costing
    ///         transaction is required since it's a view function.
    function verifyCertificate(bytes32 certificateId)
        external
        view
        returns (
            bool valid,
            string memory studentName,
            string memory studentId,
            string memory courseName,
            string memory institutionName,
            uint256 issueDate,
            address issuer
        )
    {
        Certificate memory cert = certificates[certificateId];
        require(cert.exists, "CertificateRegistry: certificate does not exist");

        return (
            cert.isValid,
            cert.studentName,
            cert.studentId,
            cert.courseName,
            cert.institutionName,
            cert.issueDate,
            cert.issuer
        );
    }

    /// @notice Total number of certificates ever issued (including revoked ones).
    function totalCertificates() external view returns (uint256) {
        return certificateIds.length;
    }

    /// @notice Get a certificate ID by its index, useful for listing all certificates in a UI.
    function getCertificateIdAt(uint256 index) external view returns (bytes32) {
        require(index < certificateIds.length, "CertificateRegistry: index out of bounds");
        return certificateIds[index];
    }
}
