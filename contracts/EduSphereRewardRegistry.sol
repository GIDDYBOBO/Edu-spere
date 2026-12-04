// SPDX-License-Identifier: MIT
pragma solidity 0.8.17;

/**
 * @title EduSphereRewardRegistry
 * @notice Non-financial, immutable registry for verifiable EduSphere Nigeria educational reward claims
 *         designed for Meta Earth (ME Network) EVM compatibility (Solidity 0.8.17 / London EVM).
 * @dev    This contract is NOT an ERC-20 token and carries zero monetary, swap, or withdrawal features.
 *         It records platform educational reward units solely for public cryptographic verification.
 */
contract EduSphereRewardRegistry {
    enum RewardCategory {
        CourseCompletion,
        QuizCompletion,
        VerifiedLearningContribution,
        EducationalResourceContribution,
        CommunityParticipation,
        AcademicAchievement
    }

    struct RewardClaim {
        bytes32 claimId;
        address recipient;
        bytes32 studentUidHash;
        string activityId;
        bytes32 activityKeyHash;
        RewardCategory category;
        uint256 rewardUnits;
        address issuer;
        uint256 claimedAt;
        bool exists;
    }

    uint256 public constant MAX_REWARD_UNITS_PER_CLAIM = 10_000;
    uint256 public constant MAX_ACTIVITY_ID_LENGTH = 128;

    address public owner;
    address public pendingOwner;
    bool public paused;
    uint256 public totalClaimsCount;
    uint256 public totalRewardUnitsRecorded;

    mapping(address => bool) private _authorizedIssuers;
    mapping(bytes32 => RewardClaim) private _claimsById;
    mapping(bytes32 => mapping(bytes32 => bool)) private _studentActivityClaimed;
    mapping(address => mapping(bytes32 => bool)) private _recipientActivityClaimed;
    mapping(address => bytes32[]) private _recipientClaimIds;

    // Custom errors
    error UnauthorizedOwner(address caller);
    error UnauthorizedPendingOwner(address caller);
    error UnauthorizedIssuer(address caller);
    error ContractPaused();
    error InvalidOwnerAddress(address account);
    error InvalidIssuerAddress(address account);
    error InvalidRecipientAddress(address recipient);
    error InvalidClaimId();
    error InvalidStudentUidHash();
    error InvalidActivityId();
    error InvalidRewardAmount(uint256 rewardUnits);
    error DuplicateClaim(bytes32 claimId);
    error DuplicateActivityClaim(bytes32 studentUidHash, bytes32 activityKeyHash);
    error DuplicateRecipientClaim(address recipient, bytes32 activityKeyHash);

    // Events
    event OwnershipTransferStarted(address indexed previousOwner, address indexed newOwner);
    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);
    event IssuerAuthorizationUpdated(
        address indexed issuer,
        bool authorized,
        address indexed updatedBy
    );
    event RegistryPauseUpdated(bool paused, address indexed updatedBy);
    event RewardClaimRecorded(
        bytes32 indexed claimId,
        address indexed recipient,
        bytes32 indexed studentUidHash,
        string activityId,
        RewardCategory category,
        uint256 rewardUnits,
        address issuer,
        uint256 claimedAt
    );

    modifier onlyOwner() {
        if (msg.sender != owner) revert UnauthorizedOwner(msg.sender);
        _;
    }

    modifier onlyAuthorizedIssuer() {
        if (!_authorizedIssuers[msg.sender]) revert UnauthorizedIssuer(msg.sender);
        _;
    }

    modifier whenNotPaused() {
        if (paused) revert ContractPaused();
        _;
    }

    constructor(address initialOwner, address initialIssuer) {
        if (initialOwner == address(0)) revert InvalidOwnerAddress(initialOwner);
        owner = initialOwner;
        emit OwnershipTransferred(address(0), initialOwner);

        if (initialIssuer != address(0)) {
            _authorizedIssuers[initialIssuer] = true;
            emit IssuerAuthorizationUpdated(initialIssuer, true, initialOwner);
        }
    }

    /**
     * @notice Begin two-step ownership transfer to avoid accidental governance lockout.
     */
    function transferOwnership(address newOwner) external onlyOwner {
        if (newOwner == address(0) || newOwner == address(this)) {
            revert InvalidOwnerAddress(newOwner);
        }
        pendingOwner = newOwner;
        emit OwnershipTransferStarted(owner, newOwner);
    }

    /**
     * @notice Complete two-step ownership transfer from the nominated address.
     */
    function acceptOwnership() external {
        if (msg.sender != pendingOwner) revert UnauthorizedPendingOwner(msg.sender);
        address previousOwner = owner;
        owner = pendingOwner;
        pendingOwner = address(0);
        emit OwnershipTransferred(previousOwner, owner);
    }

    /**
     * @notice Authorize or revoke a backend issuer address permitted to record verified educational claims.
     */
    function setIssuer(address issuer, bool authorized) external onlyOwner {
        if (issuer == address(0) || issuer == address(this)) {
            revert InvalidIssuerAddress(issuer);
        }
        _authorizedIssuers[issuer] = authorized;
        emit IssuerAuthorizationUpdated(issuer, authorized, msg.sender);
    }

    /**
     * @notice Pause or unpause new claim issuance during key rotation or incident response.
     *         Existing claims remain publicly verifiable at all times.
     */
    function setPaused(bool shouldPause) external onlyOwner {
        paused = shouldPause;
        emit RegistryPauseUpdated(shouldPause, msg.sender);
    }

    /**
     * @notice Record a single verified, non-transferable educational reward claim.
     * @param claimId Deterministic unique claim identifier generated by the backend.
     * @param recipient Verified EVM address corresponding to the student's Meta Earth identity.
     * @param studentUidHash Keccak-256 hash of the student's EduSphere UID (avoids storing PII on-chain).
     * @param activityId Canonical EduSphere activity identifier (e.g. "course:gst-101" or "quiz:utme-math-01").
     * @param category Educational reward category enum.
     * @param rewardUnits Positive non-monetary platform reward units within policy limits.
     */
    function recordRewardClaim(
        bytes32 claimId,
        address recipient,
        bytes32 studentUidHash,
        string calldata activityId,
        RewardCategory category,
        uint256 rewardUnits
    ) external onlyAuthorizedIssuer whenNotPaused {
        if (claimId == bytes32(0)) revert InvalidClaimId();
        if (recipient == address(0) || recipient == address(this)) {
            revert InvalidRecipientAddress(recipient);
        }
        if (studentUidHash == bytes32(0)) revert InvalidStudentUidHash();

        bytes memory activityBytes = bytes(activityId);
        if (!_isValidOpaqueActivityId(activityBytes)) {
            revert InvalidActivityId();
        }

        if (rewardUnits == 0 || rewardUnits > MAX_REWARD_UNITS_PER_CLAIM) {
            revert InvalidRewardAmount(rewardUnits);
        }

        if (_claimsById[claimId].exists) revert DuplicateClaim(claimId);

        bytes32 activityKeyHash = keccak256(activityBytes);

        if (_studentActivityClaimed[studentUidHash][activityKeyHash]) {
            revert DuplicateActivityClaim(studentUidHash, activityKeyHash);
        }

        if (_recipientActivityClaimed[recipient][activityKeyHash]) {
            revert DuplicateRecipientClaim(recipient, activityKeyHash);
        }

        uint256 timestamp = block.timestamp;

        _claimsById[claimId] = RewardClaim({
            claimId: claimId,
            recipient: recipient,
            studentUidHash: studentUidHash,
            activityId: activityId,
            activityKeyHash: activityKeyHash,
            category: category,
            rewardUnits: rewardUnits,
            issuer: msg.sender,
            claimedAt: timestamp,
            exists: true
        });

        _studentActivityClaimed[studentUidHash][activityKeyHash] = true;
        _recipientActivityClaimed[recipient][activityKeyHash] = true;
        _recipientClaimIds[recipient].push(claimId);

        totalClaimsCount += 1;
        totalRewardUnitsRecorded += rewardUnits;

        emit RewardClaimRecorded(
            claimId,
            recipient,
            studentUidHash,
            activityId,
            category,
            rewardUnits,
            msg.sender,
            timestamp
        );
    }

    /**
     * @notice Publicly verify whether a claim identifier has been recorded on-chain.
     */
    function verifyClaim(bytes32 claimId)
        external
        view
        returns (bool exists, RewardClaim memory claim)
    {
        claim = _claimsById[claimId];
        exists = claim.exists;
    }

    /**
     * @notice Check whether a student UID hash has already claimed a specific activity.
     */
    function hasStudentClaimedActivity(bytes32 studentUidHash, string calldata activityId)
        external
        view
        returns (bool)
    {
        return _studentActivityClaimed[studentUidHash][keccak256(bytes(activityId))];
    }

    /**
     * @notice Check whether a wallet recipient address has already claimed a specific activity.
     */
    function hasRecipientClaimedActivity(address recipient, string calldata activityId)
        external
        view
        returns (bool)
    {
        return _recipientActivityClaimed[recipient][keccak256(bytes(activityId))];
    }

    /**
     * @notice Return all claim IDs recorded for a recipient wallet address.
     */
    function getRecipientClaimIds(address recipient) external view returns (bytes32[] memory) {
        return _recipientClaimIds[recipient];
    }

    /**
     * @notice Return a bounded page of claim IDs for a recipient wallet to avoid unbounded view reads.
     */
    function getRecipientClaimIdsPaginated(
        address recipient,
        uint256 offset,
        uint256 limit
    ) external view returns (bytes32[] memory page) {
        bytes32[] storage allIds = _recipientClaimIds[recipient];
        uint256 total = allIds.length;
        if (offset >= total || limit == 0) {
            return new bytes32[](0);
        }
        uint256 end = offset + limit;
        if (end > total) {
            end = total;
        }
        uint256 count = end - offset;
        page = new bytes32[](count);
        for (uint256 i = 0; i < count; i++) {
            page[i] = allIds[offset + i];
        }
    }

    /**
     * @notice Return total number of claims recorded for a recipient wallet address.
     */
    function getRecipientClaimCount(address recipient) external view returns (uint256) {
        return _recipientClaimIds[recipient].length;
    }

    /**
     * @notice Check whether an address is currently authorized to record reward claims.
     */
    function isAuthorizedIssuer(address account) external view returns (bool) {
        return _authorizedIssuers[account];
    }

    /**
     * @dev Enforces non-empty opaque ASCII identifiers [a-zA-Z0-9_.:-] with no spaces or '@' (emails/PII).
     */
    function _isValidOpaqueActivityId(bytes memory activityBytes) internal pure returns (bool) {
        uint256 len = activityBytes.length;
        if (len == 0 || len > MAX_ACTIVITY_ID_LENGTH) {
            return false;
        }
        for (uint256 i = 0; i < len; i++) {
            bytes1 ch = activityBytes[i];
            bool ok = (ch >= 0x30 && ch <= 0x39) // 0-9
                || (ch >= 0x41 && ch <= 0x5A) // A-Z
                || (ch >= 0x61 && ch <= 0x7A) // a-z
                || ch == 0x3A // ':'
                || ch == 0x2D // '-'
                || ch == 0x5F // '_'
                || ch == 0x2E; // '.'
            if (!ok) {
                return false;
            }
        }
        return true;
    }
}
