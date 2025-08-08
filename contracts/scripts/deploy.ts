import { ethers } from "hardhat";
import * as fs from 'fs';
import * as path from 'path';

interface DeploymentInfo {
  network: string;
  zkProofVerifier: string;
  zkFlixQueue: string;
  deployer: string;
  timestamp: string;
  blockNumber: number;
}

async function main(): Promise<void> {
  const [deployer] = await ethers.getSigners();
  
  console.log("Deploying contracts with the account:", deployer.address);
  console.log("Account balance:", (await deployer.provider.getBalance(deployer.address)).toString());
  
  // Deploy ZKProofVerifier first
  console.log("\n--- Deploying ZKProofVerifier ---");
  const ZKProofVerifier = await ethers.getContractFactory("ZKProofVerifier");
  const zkProofVerifier = await ZKProofVerifier.deploy();
  await zkProofVerifier.waitForDeployment();
  
  const zkProofVerifierAddress = await zkProofVerifier.getAddress();
  console.log("ZKProofVerifier deployed to:", zkProofVerifierAddress);
  
  // Deploy ZkFlixQueue
  console.log("\n--- Deploying ZkFlixQueue ---");
  const ZkFlixQueue = await ethers.getContractFactory("ZkFlixQueue");
  const zkFlixQueue = await ZkFlixQueue.deploy();
  await zkFlixQueue.waitForDeployment();
  
  const zkFlixQueueAddress = await zkFlixQueue.getAddress();
  console.log("ZkFlixQueue deployed to:", zkFlixQueueAddress);
  
  // Set up initial configuration
  console.log("\n--- Setting up initial configuration ---");
  
  // Set verification keys for different proof types (mock keys for now)
  const mockVerificationKeys = {
    SESSION_VALIDITY: ethers.keccak256(ethers.toUtf8Bytes("session_validity_key")),
    COMPLIANCE: ethers.keccak256(ethers.toUtf8Bytes("compliance_key")),
    QUEUE_POSITION: ethers.keccak256(ethers.toUtf8Bytes("queue_position_key"))
  };
  
  await zkProofVerifier.setVerificationKey(0, mockVerificationKeys.SESSION_VALIDITY); // ProofType.SESSION_VALIDITY = 0
  await zkProofVerifier.setVerificationKey(1, mockVerificationKeys.COMPLIANCE); // ProofType.COMPLIANCE = 1
  await zkProofVerifier.setVerificationKey(2, mockVerificationKeys.QUEUE_POSITION); // ProofType.QUEUE_POSITION = 2
  
  console.log("Verification keys set for all proof types");
  
  // Verify deployment
  console.log("\n--- Verifying deployment ---");
  
  const queueLength = await zkFlixQueue.getQueueLength();
  const hasActiveSession = await zkFlixQueue.hasActiveSession();
  
  console.log("Queue length:", queueLength.toString());
  console.log("Has active session:", hasActiveSession);
  
  // Save deployment info
  const deploymentInfo: DeploymentInfo = {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    network: (global as any).network?.name || 'unknown',
    zkProofVerifier: zkProofVerifierAddress,
    zkFlixQueue: zkFlixQueueAddress,
    deployer: deployer.address,
    timestamp: new Date().toISOString(),
    blockNumber: await ethers.provider.getBlockNumber()
  };
  
  console.log("\n--- Deployment Summary ---");
  console.log(JSON.stringify(deploymentInfo, null, 2));
  
  // Save to file for frontend integration
  const deploymentPath = path.join(__dirname, '..', 'deployments', `${deploymentInfo.network}.json`);
  const deploymentDir = path.dirname(deploymentPath);
  
  if (!fs.existsSync(deploymentDir)) {
    fs.mkdirSync(deploymentDir, { recursive: true });
  }
  
  fs.writeFileSync(deploymentPath, JSON.stringify(deploymentInfo, null, 2));
  console.log(`\nDeployment info saved to: ${deploymentPath}`);
  
  // Contract verification instructions
  if (deploymentInfo.network !== "hardhat" && deploymentInfo.network !== "localhost") {
    console.log("\n--- Contract Verification ---");
    console.log("To verify contracts on Basescan, run:");
    console.log(`npx hardhat verify --network ${deploymentInfo.network} ${zkProofVerifierAddress}`);
    console.log(`npx hardhat verify --network ${deploymentInfo.network} ${zkFlixQueueAddress}`);
  }
}

main()
  .then(() => process.exit(0))
  .catch((error: Error) => {
    console.error(error);
    process.exit(1);
  });