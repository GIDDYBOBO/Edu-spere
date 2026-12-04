import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
// @ts-ignore solc ships CommonJS without bundled .d.ts
import solc from 'solc';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface CompiledRewardRegistryArtifact {
  contractName: string;
  sourcePath: string;
  compilerVersion: string;
  evmVersion: string;
  optimizer: {
    enabled: boolean;
    runs: number;
  };
  abi: any[];
  bytecode: string;
  deployedBytecode: string;
  compiledAt: string;
}

export function compileEduSphereRewardRegistry(writeArtifact = true): CompiledRewardRegistryArtifact {
  const sourcePath = path.resolve(__dirname, 'EduSphereRewardRegistry.sol');
  const source = fs.readFileSync(sourcePath, 'utf8');

  const input = {
    language: 'Solidity',
    sources: {
      'EduSphereRewardRegistry.sol': {
        content: source,
      },
    },
    settings: {
      evmVersion: 'london',
      optimizer: {
        enabled: true,
        runs: 200,
      },
      outputSelection: {
        '*': {
          '*': ['abi', 'evm.bytecode.object', 'evm.deployedBytecode.object'],
        },
      },
    },
  };

  const output = JSON.parse(solc.compile(JSON.stringify(input)));

  if (Array.isArray(output.errors)) {
    const fatalErrors = output.errors.filter((e: any) => e.severity === 'error');
    if (fatalErrors.length > 0) {
      throw new Error(
        `Solidity compilation failed:\n${fatalErrors.map((e: any) => e.formattedMessage).join('\n')}`
      );
    }
  }

  const compiledContract = output.contracts?.['EduSphereRewardRegistry.sol']?.EduSphereRewardRegistry;
  if (!compiledContract?.evm?.bytecode?.object) {
    throw new Error('Compiled artifact missing bytecode for EduSphereRewardRegistry.');
  }

  const artifact: CompiledRewardRegistryArtifact = {
    contractName: 'EduSphereRewardRegistry',
    sourcePath: 'contracts/EduSphereRewardRegistry.sol',
    compilerVersion: typeof solc.version === 'function' ? solc.version() : '0.8.17',
    evmVersion: 'london',
    optimizer: {
      enabled: true,
      runs: 200,
    },
    abi: compiledContract.abi,
    bytecode: `0x${compiledContract.evm.bytecode.object}`,
    deployedBytecode: `0x${compiledContract.evm.deployedBytecode.object}`,
    compiledAt: new Date().toISOString(),
  };

  if (writeArtifact) {
    const outDir = path.resolve(__dirname, 'artifacts');
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(
      path.join(outDir, 'EduSphereRewardRegistry.json'),
      JSON.stringify(artifact, null, 2),
      'utf8'
    );
  }

  return artifact;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const artifact = compileEduSphereRewardRegistry(true);
  console.log(
    JSON.stringify(
      {
        ok: true,
        contractName: artifact.contractName,
        compilerVersion: artifact.compilerVersion,
        evmVersion: artifact.evmVersion,
        bytecodeBytes: (artifact.bytecode.length - 2) / 2,
        abiEntries: artifact.abi.length,
        artifactFile: 'contracts/artifacts/EduSphereRewardRegistry.json',
      },
      null,
      2
    )
  );
}
