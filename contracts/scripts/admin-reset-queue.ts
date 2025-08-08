import { ethers } from "hardhat";
import type { ZkFlixQueue } from "../typechain-types";

async function main() {
  const contractAddress = process.env.ZKFLIX_QUEUE_CONTRACT_ADDRESS;
  
  if (!contractAddress) {
    console.error("❌ ZKFLIX_QUEUE_CONTRACT_ADDRESS not set in environment");
    process.exit(1);
  }
  
  console.log("🔄 Resetting zkflix queue...");
  
  // Get a signer for the contract
  const [signer] = await ethers.getSigners();
  const ZkFlixQueueFactory = await ethers.getContractFactory("ZkFlixQueue");
  const contract = ZkFlixQueueFactory.attach(contractAddress).connect(signer) as ZkFlixQueue;

  console.log("📋 Current queue state:");
  try {
    const queueLength = await contract.getQueueLength();
    const hasActiveSession = await contract.hasActiveSession();
    
    console.log(`Queue length: ${queueLength}`);
    console.log(`Has active session: ${hasActiveSession}`);
    
    if (queueLength > 0n || hasActiveSession) {
      console.log("⚠️  Resetting queue...");
      
      // Force end active session if exists
      if (hasActiveSession) {
        console.log("Ending active session...");
        const tx1 = await contract.forceEndSession();
        await tx1.wait();
        console.log("✅ Active session ended");
      }
      
      // Reset queue
      console.log("Resetting queue...");
      const tx2 = await contract.resetQueue();
      await tx2.wait();
      console.log("✅ Queue reset completed");
      
      // Verify reset
      const newLength = await contract.getQueueLength();
      const newActiveSession = await contract.hasActiveSession();
      console.log(`New queue length: ${newLength}`);
      console.log(`New active session: ${newActiveSession}`);
      
    } else {
      console.log("✅ Queue is already empty, no reset needed");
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