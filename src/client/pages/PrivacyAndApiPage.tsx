import React, { useState } from 'react';
import {
  Copy,
  Check,
  CheckCircle2,
  ExternalLink,
} from 'lucide-react';

export const PrivacyAndApiPage: React.FC = () => {
  const [dataMasking, setDataMasking] = useState<boolean>(true);
  const [aesEncryption, setAesEncryption] = useState<boolean>(true);
  const [apiKeyRotation, setApiKeyRotation] = useState<boolean>(true);
  const [ipWhitelisting, setIpWhitelisting] = useState<boolean>(true);

  const [activeEndpoint, setActiveEndpoint] = useState<string>('GET /v1/privacy/policies');
  const [testResult, setTestResult] = useState<string | null>(null);
  const [testLoading, setTestLoading] = useState<boolean>(false);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);

  const codeSnippet = `{
  "status": "success",
  "policy_enforced": true,
  "transaction_hash": "0x5f9c8...e2",
  "timestamp": "2026-11-20T05:20:00Z"
}`;

  const handleTestEndpoint = () => {
    setTestLoading(true);
    setTimeout(() => {
      setTestLoading(false);
      setTestResult('HTTP 200 OK — Policy Verified & Active');
      setTimeout(() => setTestResult(null), 3500);
    }, 600);
  };

  const handleCopyCode = () => {
    navigator.clipboard.writeText(codeSnippet);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  // Audit Logs from Image 1
  const auditLogs = [
    { timestamp: '10:45 AM', action: 'Anonymize User Data', hash: '0x7a3...8f9e', status: 'Masked', statusColor: 'bg-emerald-50 text-emerald-700 border-emerald-200/60' },
    { timestamp: '10:30 AM', action: 'Tombstone Expired Data', hash: '0x2e0...41cd', status: 'Deleted', statusColor: 'bg-rose-50 text-rose-700 border-rose-200/60' },
    { timestamp: '09:12 AM', action: 'Audit Log Rotation', hash: '--', status: 'Archived', statusColor: 'bg-slate-100 text-slate-600 border-slate-200/80' },
  ];

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-10">
      {/* Page Header */}
      <div>
        <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-slate-900">
          Privacy & API
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Quản trị an ninh thông tin, tuân thủ khử nhận dạng dữ liệu cá nhân và trung tâm OpenAPI.
        </p>
      </div>

      {/* Top Row: Security Governance & Audit (Left) + Developer OpenAPI Hub (Right) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Top-Left: Privacy & Data Compliance Radial Gauge */}
        <div className="apple-card p-6 bg-white flex flex-col justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 tracking-tight">
              Security Governance & Audit
            </h2>
            <p className="text-xs text-slate-400 font-medium mt-0.5">Privacy & Data Compliance</p>
          </div>

          <div className="flex items-center space-x-8 py-5">
            {/* Circular Ring Gauge (Image 1 replica: cyan-to-emerald gradient) */}
            <div className="relative w-32 h-32 flex items-center justify-center shrink-0">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                <defs>
                  <linearGradient id="complianceGradient" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#06b6d4" />
                    <stop offset="100%" stopColor="#10b981" />
                  </linearGradient>
                </defs>
                {/* Background Ring */}
                <circle cx="50" cy="50" r="40" stroke="#f1f5f9" strokeWidth="9" fill="none" />
                {/* Active Ring (100% full) */}
                <circle
                  cx="50"
                  cy="50"
                  r="40"
                  stroke="url(#complianceGradient)"
                  strokeWidth="9"
                  strokeDasharray="251.32"
                  strokeDashoffset="0"
                  strokeLinecap="round"
                  fill="none"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-sm font-bold text-slate-900 leading-tight">100%</span>
                <span className="text-[9px] text-slate-400 font-medium">Compliant</span>
              </div>
            </div>

            {/* Score Rating & Monitoring Status */}
            <div className="space-y-2 border-l border-slate-100 pl-6">
              <div>
                <p className="text-sm font-bold text-slate-900">Score Rating: A+</p>
                <div className="flex items-center text-xs font-semibold text-emerald-600 mt-1">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 mr-2 animate-pulse"></span>
                  Monitoring Active
                </div>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Đã khóa toàn bộ PII công khai, duy trì bia mộ khử nhận dạng vĩnh viễn (KT34).
              </p>
            </div>
          </div>
        </div>

        {/* Top-Right: Developer OpenAPI Hub (Image 1 replica) */}
        <div className="apple-card p-6 bg-white flex flex-col justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 tracking-tight">
              Developer OpenAPI Hub
            </h2>
            <p className="text-xs text-slate-400 font-medium mt-0.5">OpenAPI Explorer & Knowledge Base</p>
          </div>

          {/* Endpoints List with colorful method tags */}
          <div className="space-y-2.5 my-3">
            {/* GET Endpoint */}
            <div
              onClick={() => setActiveEndpoint('GET /v1/privacy/policies')}
              className={`p-2.5 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${
                activeEndpoint === 'GET /v1/privacy/policies'
                  ? 'border-cyan-400 bg-cyan-50/40 shadow-xs'
                  : 'border-slate-100 bg-slate-50/60 hover:bg-slate-100/70'
              }`}
            >
              <div className="flex items-center space-x-3">
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-cyan-100 text-cyan-800">
                  GET
                </span>
                <span className="font-mono text-xs text-slate-800 font-medium">/v1/privacy/policies</span>
              </div>
              <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
            </div>

            {/* POST Endpoint */}
            <div
              onClick={() => setActiveEndpoint('POST /v1/data/tombstone')}
              className={`p-2.5 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${
                activeEndpoint === 'POST /v1/data/tombstone'
                  ? 'border-purple-400 bg-purple-50/40 shadow-xs'
                  : 'border-slate-100 bg-slate-50/60 hover:bg-slate-100/70'
              }`}
            >
              <div className="flex items-center space-x-3">
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-purple-100 text-purple-800">
                  POST
                </span>
                <span className="font-mono text-xs text-slate-800 font-medium">/v1/data/tombstone</span>
              </div>
              <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
            </div>

            {/* DELETE Endpoint */}
            <div
              onClick={() => setActiveEndpoint('DELETE /v1/access/revoke')}
              className={`p-2.5 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${
                activeEndpoint === 'DELETE /v1/access/revoke'
                  ? 'border-rose-400 bg-rose-50/40 shadow-xs'
                  : 'border-slate-100 bg-slate-50/60 hover:bg-slate-100/70'
              }`}
            >
              <div className="flex items-center space-x-3">
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-100 text-rose-800">
                  DELETE
                </span>
                <span className="font-mono text-xs text-slate-800 font-medium">/v1/access/revoke</span>
              </div>
              <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
            </div>
          </div>
        </div>
      </div>

      {/* Middle Row: Security & Access Control (Left) + Code Viewer (Right) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
        {/* Middle-Left: Security & Access Control (Toggles) */}
        <div className="apple-card p-6 bg-white space-y-4">
          <h2 className="text-base font-bold text-slate-900 tracking-tight">
            Security & Access Control
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            {/* Toggle 1: Data Masking (Green) */}
            <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50/80 border border-slate-100">
              <span className="text-xs font-semibold text-slate-800">Data Masking</span>
              <button
                type="button"
                onClick={() => setDataMasking(!dataMasking)}
                className={`w-11 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors duration-300 ${
                  dataMasking ? 'bg-[#34c759]' : 'bg-slate-300'
                }`}
              >
                <div className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform duration-300 ${dataMasking ? 'translate-x-5' : 'translate-x-0'}`}></div>
              </button>
            </div>

            {/* Toggle 2: AES-256 Encryption (Green) */}
            <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50/80 border border-slate-100">
              <span className="text-xs font-semibold text-slate-800">AES-256 Encryption</span>
              <button
                type="button"
                onClick={() => setAesEncryption(!aesEncryption)}
                className={`w-11 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors duration-300 ${
                  aesEncryption ? 'bg-[#34c759]' : 'bg-slate-300'
                }`}
              >
                <div className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform duration-300 ${aesEncryption ? 'translate-x-5' : 'translate-x-0'}`}></div>
              </button>
            </div>

            {/* Toggle 3: Strict API Key Rotation (Blue) */}
            <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50/80 border border-slate-100">
              <span className="text-xs font-semibold text-slate-800">Strict API Key Rotation</span>
              <button
                type="button"
                onClick={() => setApiKeyRotation(!apiKeyRotation)}
                className={`w-11 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors duration-300 ${
                  apiKeyRotation ? 'bg-[#0071e3]' : 'bg-slate-300'
                }`}
              >
                <div className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform duration-300 ${apiKeyRotation ? 'translate-x-5' : 'translate-x-0'}`}></div>
              </button>
            </div>

            {/* Toggle 4: IP Whitelisting (Blue) */}
            <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50/80 border border-slate-100">
              <span className="text-xs font-semibold text-slate-800">IP Whitelisting</span>
              <button
                type="button"
                onClick={() => setIpWhitelisting(!ipWhitelisting)}
                className={`w-11 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors duration-300 ${
                  ipWhitelisting ? 'bg-[#0071e3]' : 'bg-slate-300'
                }`}
              >
                <div className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform duration-300 ${ipWhitelisting ? 'translate-x-5' : 'translate-x-0'}`}></div>
              </button>
            </div>
          </div>
        </div>

        {/* Middle-Right: Code Viewer (Image 1 replica) */}
        <div className="apple-card p-6 bg-white flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center space-x-2">
              <h2 className="text-base font-bold text-slate-900 tracking-tight">Code Viewer</h2>
              <button
                type="button"
                onClick={handleCopyCode}
                className="text-xs text-slate-400 hover:text-slate-700 flex items-center gap-1 cursor-pointer ml-2"
              >
                {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedCode ? 'Copied' : 'Copy'}
              </button>
            </div>

            {/* Test Endpoint Blue Button */}
            <button
              type="button"
              onClick={handleTestEndpoint}
              disabled={testLoading}
              className="px-3.5 py-1.5 bg-[#0071e3] hover:bg-[#0077ed] text-white text-xs font-semibold rounded-full shadow-sm cursor-pointer transition active:scale-95 disabled:opacity-50"
            >
              {testLoading ? 'Calling...' : 'Test Endpoint'}
            </button>
          </div>

          {testResult && (
            <div className="mb-2 p-2 bg-emerald-50 border border-emerald-200/80 rounded-xl text-emerald-800 text-[11px] font-semibold flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              {testResult}
            </div>
          )}

          {/* Syntax-highlighted JSON Card (matching Image 1) */}
          <div className="p-4 rounded-2xl bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto shadow-inner leading-relaxed">
            <pre>
              <code className="text-slate-300">{codeSnippet}</code>
            </pre>
          </div>
        </div>
      </div>

      {/* Bottom Card: Data Privacy & Tombstone Audit Log (Image 1 exact replica) */}
      <div className="apple-card p-6 bg-white overflow-hidden">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-bold text-slate-900 tracking-tight">
            Data Privacy & Tombstone Audit Log
          </h2>
          <span className="text-xs text-slate-400">Immutable blockchain & tombstone events</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase tracking-wider">
                <th className="pb-3 font-semibold">Timestamp</th>
                <th className="pb-3 font-semibold">Action</th>
                <th className="pb-3 font-semibold">Target Hash</th>
                <th className="pb-3 font-semibold text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {auditLogs.map((log, idx) => (
                <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3.5 text-slate-500 font-medium">{log.timestamp}</td>
                  <td className="py-3.5 font-semibold text-slate-900">{log.action}</td>
                  <td className="py-3.5 font-mono text-[11px] text-slate-500">{log.hash}</td>
                  <td className="py-3.5 text-right">
                    <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold border shadow-2xs ${log.statusColor}`}>
                      {log.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
