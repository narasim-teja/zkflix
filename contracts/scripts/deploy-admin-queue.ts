import { ethers } from "hardhat";

async function main() {
  console.log("Deploying zkflix queue with admin functions...");

  // Get the ContractFactory for ZkFlixQueue
  const ZkFlixQueue = await ethers.getContractFactory("ZkFlixQueue");

  // Deploy the contract
  console.log("Deploying ZkFlixQueue with admin functions...");
  const zkflixQueue = await ZkFlixQueue.deploy();

  await zkflixQueue.waitForDeployment();
  const queueAddress = await zkflixQueue.getAddress();

  console.log("ZkFlixQueue deployed to:", queueAddress);

  // Wait for a few block confirmations
  console.log("Waiting for confirmations...");
  await zkflixQueue.deploymentTransaction()?.wait(3);

  console.log("\n--- Deployment Summary ---");
  console.log(`ZkFlixQueue (with admin functions): ${queueAddress}`);
  
  console.log("\n--- Admin Functions Available ---");
  console.log("• resetQueue() - Reset entire queue for testing");
  console.log("• forceRemoveFromQueue(address) - Remove stuck user");
  console.log("• forceEndSession() - End any active session");  
  console.log("• setMaxSessionDuration(uint256) - Adjust session duration");
  console.log("• getQueueState() - Get detailed queue state");
  
  console.log("\n--- Update your TEE backend .env ---");
  console.log(`ZKFLIX_QUEUE_CONTRACT_ADDRESS=${queueAddress}`);
  
  return queueAddress;
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });