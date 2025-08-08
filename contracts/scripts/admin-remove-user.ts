import { ethers } from "hardhat";
import type { ZkFlixQueue } from "../typechain-types";

async function main() {
  const contractAddress = process.env.ZKFLIX_QUEUE_CONTRACT_ADDRESS;
  const userAddress = process.argv[2];
  
  if (!contractAddress) {
    console.error("❌ ZKFLIX_QUEUE_CONTRACT_ADDRESS not set in environment");
    process.exit(1);
  }
  
  if (!userAddress || !ethers.isAddress(userAddress)) {
    console.log("❌ Usage: npx hardhat run scripts/admin-remove-user.ts --network base-sepolia -- <userAddress>");
    console.log("❌ Please provide a valid Ethereum address");
    process.exit(1);
  }
  
  console.log(`🔄 Removing user ${userAddress} from queue...`);
  console.log(`Contract: ${contractAddress}`);
  
  // Get a signer for the contract
  const [signer] = await ethers.getSigners();
  const ZkFlixQueueFactory = await ethers.getContractFactory("ZkFlixQueue");
  const contract = ZkFlixQueueFactory.attach(contractAddress).connect(signer) as ZkFlixQueue;

  try {
    // Check if user is in queue
    const position = await contract.getQueuePosition(userAddress);
    const isInQueue = position < BigInt(Number.MAX_SAFE_INTEGER);
    
    console.log(`User position: ${isInQueue ? position.toString() : 'Not in queue'}`);
    
    if (isInQueue) {
      console.log("⚠️  Removing user from queue...");
      
      const tx = await contract.forceRemoveFromQueue(userAddress);
      await tx.wait();
      
      console.log("✅ User removed from queue");
      console.log(`Transaction: ${tx.hash}`);
      
      // Verify removal
      const newPosition = await contract.getQueuePosition(userAddress);
      const stillInQueue = newPosition < BigInt(Number.MAX_SAFE_INTEGER);
      console.log(`User still in queue: ${stillInQueue}`);
      
    } else {
      console.log("ℹ️  User is not in queue");
    }
    
  } catch (error) {
    console.error("❌ Error:", error);
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });