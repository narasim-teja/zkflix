import { ethers } from "hardhat";
import type { ZkFlixQueue } from "../typechain-types";

async function main() {
  const contractAddress = process.env.ZKFLIX_QUEUE_CONTRACT_ADDRESS;
  
  if (!contractAddress) {
    console.error("❌ ZKFLIX_QUEUE_CONTRACT_ADDRESS not set in environment");
    process.exit(1);
  }
  
  console.log("📊 Checking zkflix queue status...");
  console.log(`Contract: ${contractAddress}`);
  console.log("");
  
  // Get a signer for the contract
  const [signer] = await ethers.getSigners();
  const ZkFlixQueueFactory = await ethers.getContractFactory("ZkFlixQueue");
  const contract = ZkFlixQueueFactory.attach(contractAddress).connect(signer) as ZkFlixQueue;

  try {
    // Basic queue info
    const queueLength = await contract.getQueueLength();
    const hasActiveSession = await contract.hasActiveSession();
    const nextUser = await contract.getNextUser();
    
    console.log("🔍 Queue Status:");
    console.log(`Queue length: ${queueLength}`);
    console.log(`Has active session: ${hasActiveSession}`);
    console.log(`Next user: ${nextUser === ethers.ZeroAddress ? 'None' : nextUser}`);
    console.log("");
    
    // Check specific user if provided
    const userAddress = process.argv[2];
    if (userAddress && ethers.isAddress(userAddress)) {
      console.log(`👤 User Status (${userAddress}):`);
      const position = await contract.getQueuePosition(userAddress);
      const isInQueue = position < BigInt(Number.MAX_SAFE_INTEGER);
      
      if (isInQueue) {
        console.log(`Position in queue: ${position}`);
        console.log(`Is next: ${nextUser.toLowerCase() === userAddress.toLowerCase()}`);
      } else {
        console.log("User is not in queue");
      }
    }
    
    console.log("");
    console.log("🛠️  Available admin commands:");
    console.log("• Reset queue: npx hardhat run scripts/admin-reset-queue.ts --network base-sepolia");
    console.log("• Remove user: npx hardhat run scripts/admin-remove-user.ts --network base-sepolia -- <address>");
    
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