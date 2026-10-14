import { type ScanResult } from '../../types.js';
/** Track local include inputs as well as the entry spec for cache invalidation. */
export declare function xcodeGenSpecFiles(projectRoot: string, entryFile: string): string[];
export declare function isXcodeGenSpec(file: string, projectRoot?: string): boolean;
export declare function scanXcodeGen(projectRoot: string, stackRoot: string): ScanResult;
//# sourceMappingURL=xcodegen-parser.d.ts.map