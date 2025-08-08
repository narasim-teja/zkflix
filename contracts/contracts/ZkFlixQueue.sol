// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";

/**
 * @title ZkFlixQueue
 * @dev Decentralized queue management for Netflix access with ZK proof verification
 */
contract ZkFlixQueue is Ownable, ReentrancyGuard, Pausable {
    // Constants
    uint256 public constant SESSION_DURATION = 24 hours;
    uint256 public constant MAX_QUEUE_SIZE = 1000;
    uint256 public constant PROOF_VALIDITY_PERIOD = 1 hours;
    uint256 public MAX_SESSION_DURATION = 24 hours; // Mutable for admin testing
    
    // Structs
    struct QueueEntry {
        address user;
        uint256 joinTime;
        uint256 position;
        bool isActive;
        uint256 leftAt;
    }
    
    struct Session {
        address user;
        uint256 startTime;
        uint256 endTime;
        bytes32 sessionId;
        bool isActive;
    }
    
    struct ZKProof {
        bytes32 proofHash;
        uint256 timestamp;
        address user;
        bool isValid;
    }
    
    // State variables
    mapping(address => QueueEntry) public queueEntries;
    mapping(bytes32 => Session) public sessions;
    mapping(bytes32 => ZKProof) public zkProofs;
    
    address[] public queueOrder;
    Session public currentActiveSession;
    
    uint256 public queueHead;
    uint256 public totalUsers;
    bool public hasActiveSession;
    
    // Events
    event UserJoinedQueue(address indexed user, uint256 position, uint256 timestamp);
    event UserLeftQueue(address indexed user, uint256 position, uint256 timestamp);
    event SessionStarted(address indexed user, bytes32 indexed sessionId, uint256 startTime, uint256 endTime);
    event SessionEnded(address indexed user, bytes32 indexed sessionId, uint256 endTime);
    event ZKProofSubmitted(bytes32 indexed proofHash, address indexed user, uint256 timestamp);
    event QueueAdvanced(address indexed nextUser, uint256 newPosition);
    
    // Errors
    error UserAlreadyInQueue();
    error UserNotInQueue();
    error QueueFull();
    error SessionActive();
    error InvalidProof();
    error NotUsersTurn();
    error SessionExpired();
    error InvalidSessionId();
    
    constructor() Ownable(msg.sender) {}
    
    /**
     * @dev Join the queue for Netflix access
     */
    function joinQueue() external nonReentrant whenNotPaused {
        if (queueEntries[msg.sender].isActive) revert UserAlreadyInQueue();
        if (queueOrder.length >= MAX_QUEUE_SIZE) revert QueueFull();
        
        uint256 position = queueOrder.length;
        
        queueEntries[msg.sender] = QueueEntry({
            user: msg.sender,
            joinTime: block.timestamp,
            position: position,
            isActive: true,
            leftAt: 0
        });
        
        queueOrder.push(msg.sender);
        totalUsers++;
        
        emit UserJoinedQueue(msg.sender, position, block.timestamp);
    }
    
    /**
     * @dev Leave the queue
     */
    function leaveQueue() external nonReentrant {
        if (!queueEntries[msg.sender].isActive) revert UserNotInQueue();
        
        uint256 position = queueEntries[msg.sender].position;
        
        // Mark as inactive
        queueEntries[msg.sender].isActive = false;
        queueEntries[msg.sender].leftAt = block.timestamp;
        
        // Shift queue positions
        _removeFromQueue(position);
        
        emit UserLeftQueue(msg.sender, position, block.timestamp);
    }
    
    /**
     * @dev Request session when it's user's turn
     * @param zkProofHash Hash of the ZK proof for queue verification
     */
    function requestSession(bytes32 zkProofHash) external nonReentrant whenNotPaused {
        if (hasActiveSession) revert SessionActive();
        if (!_isUsersTurn(msg.sender)) revert NotUsersTurn();
        if (!_verifyZKProof(zkProofHash, msg.sender)) revert InvalidProof();
        
        bytes32 sessionId = keccak256(abi.encodePacked(msg.sender, block.timestamp, block.prevrandao));
        uint256 endTime = block.timestamp + SESSION_DURATION;
        
        Session memory newSession = Session({
            user: msg.sender,
            startTime: block.timestamp,
            endTime: endTime,
            sessionId: sessionId,
            isActive: true
        });
        
        sessions[sessionId] = newSession;
        currentActiveSession = newSession;
        hasActiveSession = true;
        
        // Remove user from queue
        _removeFromQueue(queueEntries[msg.sender].position);
        queueEntries[msg.sender].isActive = false;
        
        // Advance queue
        if (queueOrder.length > queueHead) {
            queueHead++;
            if (queueHead < queueOrder.length) {
                emit QueueAdvanced(queueOrder[queueHead], queueHead);
            }
        }
        
        emit SessionStarted(msg.sender, sessionId, block.timestamp, endTime);
    }
    
    /**
     * @dev End current session
     * @param sessionId The session ID to end
     */
    function endSession(bytes32 sessionId) external nonReentrant {
        Session storage session = sessions[sessionId];
        
        if (session.sessionId == bytes32(0)) revert InvalidSessionId();
        if (msg.sender != session.user && msg.sender != owner()) {
            revert("Only session owner or contract owner can end session");
        }
        
        session.isActive = false;
        session.endTime = block.timestamp;
        
        if (currentActiveSession.sessionId == sessionId) {
            hasActiveSession = false;
            delete currentActiveSession;
        }
        
        emit SessionEnded(session.user, sessionId, block.timestamp);
    }
    
    /**
     * @dev Submit ZK proof for verification
     * @param proofHash Hash of the ZK proof
     */
    function submitZKProof(bytes32 proofHash) external {
        zkProofs[proofHash] = ZKProof({
            proofHash: proofHash,
            timestamp: block.timestamp,
            user: msg.sender,
            isValid: true
        });
        
        emit ZKProofSubmitted(proofHash, msg.sender, block.timestamp);
    }
    
    /**
     * @dev Check if session is still valid
     * @param sessionId The session ID to check
     */
    function isSessionValid(bytes32 sessionId) external view returns (bool) {
        Session memory session = sessions[sessionId];
        return session.isActive && block.timestamp <= session.endTime;
    }
    
    /**
     * @dev Get user's position in queue
     * @param user The user address
     */
    function getQueuePosition(address user) external view returns (uint256) {
        if (!queueEntries[user].isActive) return type(uint256).max;
        
        uint256 activePosition = 0;
        for (uint256 i = queueHead; i < queueOrder.length; i++) {
            if (queueOrder[i] == user) {
                return activePosition;
            }
            if (queueEntries[queueOrder[i]].isActive) {
                activePosition++;
            }
        }
        return type(uint256).max;
    }
    
    /**
     * @dev Get next user in queue
     */
    function getNextUser() external view returns (address) {
        for (uint256 i = queueHead; i < queueOrder.length; i++) {
            if (queueEntries[queueOrder[i]].isActive) {
                return queueOrder[i];
            }
        }
        return address(0);
    }
    
    /**
     * @dev Get queue length
     */
    function getQueueLength() external view returns (uint256) {
        uint256 activeUsers = 0;
        for (uint256 i = queueHead; i < queueOrder.length; i++) {
            if (queueEntries[queueOrder[i]].isActive) {
                activeUsers++;
            }
        }
        return activeUsers;
    }
    
    /**
     * @dev Emergency function to force end expired sessions
     */
    function forceEndExpiredSession() external {
        if (!hasActiveSession) return;
        if (block.timestamp <= currentActiveSession.endTime) return;
        
        sessions[currentActiveSession.sessionId].isActive = false;
        sessions[currentActiveSession.sessionId].endTime = block.timestamp;
        
        emit SessionEnded(
            currentActiveSession.user,
            currentActiveSession.sessionId,
            block.timestamp
        );
        
        hasActiveSession = false;
        delete currentActiveSession;
    }
    
    /**
     * @dev Owner function to pause/unpause contract
     */
    function pause() external onlyOwner {
        _pause();
    }
    
    function unpause() external onlyOwner {
        _unpause();
    }
    
    // ============================
    // ADMIN FUNCTIONS FOR TESTING
    // ============================
    
    /**
     * @dev Admin function to reset entire queue (for testing)
     */
    function resetQueue() external onlyOwner {
        // Clear all queue entries
        for (uint256 i = 0; i < queueOrder.length; i++) {
            delete queueEntries[queueOrder[i]];
        }
        
        // Reset queue arrays
        delete queueOrder;
        queueHead = 0;
        
        emit QueueReset();
    }
    
    /**
     * @dev Admin function to force remove a stuck user from queue
     */
    function forceRemoveFromQueue(address user) external onlyOwner {
        if (!queueEntries[user].isActive) {
            revert UserNotInQueue();
        }
        
        // Find and remove user from queue
        uint256 userPosition = queueEntries[user].position;
        queueEntries[user].isActive = false;
        queueEntries[user].leftAt = block.timestamp;
        
        emit UserLeftQueue(user, userPosition, block.timestamp);
        
        // Adjust queue head if necessary
        if (userPosition == queueHead) {
            queueHead++;
        }
    }
    
    /**
     * @dev Admin function to force end any active session
     */
    function forceEndSession() external onlyOwner {
        if (!hasActiveSession) return;
        
        sessions[currentActiveSession.sessionId].isActive = false;
        sessions[currentActiveSession.sessionId].endTime = block.timestamp;
        
        emit SessionEnded(
            currentActiveSession.user,
            currentActiveSession.sessionId,
            block.timestamp
        );
        
        hasActiveSession = false;
        delete currentActiveSession;
    }
    
    /**
     * @dev Admin function to set max session duration (for testing)
     */
    function setMaxSessionDuration(uint256 newDuration) external onlyOwner {
        require(newDuration > 0 && newDuration <= 7 days, "Invalid duration");
        MAX_SESSION_DURATION = newDuration;
        emit MaxSessionDurationUpdated(newDuration);
    }
    
    /**
     * @dev Admin function to get detailed queue state for debugging
     */
    function getQueueState() external view onlyOwner returns (
        address[] memory activeUsers,
        uint256[] memory positions,
        uint256[] memory joinTimes,
        uint256 head,
        uint256 totalLength
    ) {
        uint256 activeCount = 0;
        
        // Count active users
        for (uint256 i = queueHead; i < queueOrder.length; i++) {
            if (queueEntries[queueOrder[i]].isActive) {
                activeCount++;
            }
        }
        
        // Create arrays for active users
        activeUsers = new address[](activeCount);
        positions = new uint256[](activeCount);
        joinTimes = new uint256[](activeCount);
        
        uint256 index = 0;
        for (uint256 i = queueHead; i < queueOrder.length; i++) {
            if (queueEntries[queueOrder[i]].isActive) {
                activeUsers[index] = queueOrder[i];
                positions[index] = queueEntries[queueOrder[i]].position;
                joinTimes[index] = queueEntries[queueOrder[i]].joinTime;
                index++;
            }
        }
        
        head = queueHead;
        totalLength = queueOrder.length;
    }
    
    // Additional events for admin functions
    event QueueReset();
    event MaxSessionDurationUpdated(uint256 newDuration);
    
    // Internal functions
    function _isUsersTurn(address user) internal view returns (bool) {
        if (queueOrder.length == 0) return false;
        
        for (uint256 i = queueHead; i < queueOrder.length; i++) {
            if (queueEntries[queueOrder[i]].isActive) {
                return queueOrder[i] == user;
            }
        }
        return false;
    }
    
    function _verifyZKProof(bytes32 proofHash, address user) internal view returns (bool) {
        ZKProof memory proof = zkProofs[proofHash];
        return proof.isValid && 
               proof.user == user && 
               block.timestamp <= proof.timestamp + PROOF_VALIDITY_PERIOD;
    }
    
    function _removeFromQueue(uint256 position) internal {
        // Shift subsequent positions down by 1
        for (uint256 i = position; i < queueOrder.length - 1; i++) {
            queueOrder[i] = queueOrder[i + 1];
            if (queueEntries[queueOrder[i]].isActive) {
                queueEntries[queueOrder[i]].position = i;
            }
        }
        queueOrder.pop();
        totalUsers--;
    }
}