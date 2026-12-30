import React, { useState, useEffect } from 'react';
import { 
  Building2, MapPin, Scale, Search, BookOpen, FileText, CheckCircle2, 
  XCircle, AlertTriangle, ShieldAlert, Sparkles, RefreshCw, Bookmark, 
  Download, ExternalLink, HelpCircle, ChevronRight, Layers, Compass, Info, Trash2
} from 'lucide-react';

interface ZoningDistrictInfo {
  name: string;
  description: string;
  maxHeight: { limit: number; unit: string; stories: number };
  minLotArea: { limit: number; unit: string };
  minLotWidth: { limit: number; unit: string };
  maxLotOccupancy: { limit: number; unit: string };
  maxFAR: { limit: number; unit: string };
  minFrontYard: { limit: number; unit: string };
  minRearYard: { limit: number; unit: string };
  minSideYard: { limit: number; unit: string };
  minPerviousSurface: { limit: number; unit: string };
  parking: { limit: number; unit: string };
  penthouse: { maxHeight: number; maxStories: number; setbackRatio: number };
  alleyLot: { allowed: boolean; notes: string };
  hprbTrigger: string;
  dcmrReference: string;
}

interface ComplianceParameter {
  name: string;
  allowed: string;
  proposed: string;
  status: 'Pass' | 'Fail' | 'Warning' | 'N/A';
  note: string;
}

interface AnalysisResult {
  summary: string;
  overallStatus: 'Compliant' | 'Non-Compliant' | 'Requires Review';
  parameters: ComplianceParameter[];
  hprbNotes: string;
  alleyLotNotes: string;
  recommendations: string[];
}

interface SavedProject {
  id: string;
  timestamp: string;
  projectName: string;
  projectType: string;
  location: string;
  zoningDistrict: string;
  analysis: AnalysisResult;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<'analyzer' | 'library' | 'assistant' | 'saved'>('analyzer');
  const [libraryData, setLibraryData] = useState<Record<string, ZoningDistrictInfo>>({});
  const [loadingLibrary, setLoadingLibrary] = useState(true);

  // Form Inputs
  const [projectName, setProjectName] = useState('Logan Circle Mixed-Use Addition');
  const [projectType, setProjectType] = useState('Commercial / Multi-Family');
  const [location, setLocation] = useState('1425 14th St NW, Washington, DC');
  const [zoningDistrict, setZoningDistrict] = useState('MU-4');
  const [isAlleyLot, setIsAlleyLot] = useState(false);
  const [isHistoricDistrict, setIsHistoricDistrict] = useState(true);

  const [proposedHeight, setProposedHeight] = useState('48');
  const [proposedStories, setProposedStories] = useState('4');
  const [proposedLotArea, setProposedLotArea] = useState('3200');
  const [proposedLotOccupancy, setProposedLotOccupancy] = useState('65');
  const [proposedFAR, setProposedFAR] = useState('2.4');
  const [proposedFrontYard, setProposedFrontYard] = useState('0');
  const [proposedRearYard, setProposedRearYard] = useState('18');
  const [proposedSideYard, setProposedSideYard] = useState('0');
  const [proposedPerviousSurface, setProposedPerviousSurface] = useState('15');
  const [proposedParking, setProposedParking] = useState('2');
  const [proposedPenthouseHeight, setProposedPenthouseHeight] = useState('10');
  const [proposedPenthouseSetback, setProposedPenthouseSetback] = useState('1:1');

  const [analyzing, setAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null);

  // AI Assistant state
  const [aiQuestion, setAiQuestion] = useState('');
  const [aiAnswer, setAiAnswer] = useState('');
  const [askingAi, setAskingAi] = useState(false);

  // Saved Projects state
  const [savedProjects, setSavedProjects] = useState<SavedProject[]>([]);

  // PropertyQuest lookup state
  const [lookingUpAddress, setLookingUpAddress] = useState(false);
  const [propertyQuestData, setPropertyQuestData] = useState<any>(null);
  const [isCFAJurisdiction, setIsCFAJurisdiction] = useState(false);

  const lookupPropertyQuest = async () => {
    if (!location.trim()) {
      alert("Please enter a project address first.");
      return;
    }
    setLookingUpAddress(true);
    try {
      const res = await fetch('/api/lookup-address', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address: location })
      });
      const data = await res.json();
      if (data.success && data.data) {
        const info = data.data;
        setPropertyQuestData(info);
        // zoningDistrict remains under manual user control
        if (typeof info.isHistoricDistrict === 'boolean') {
          setIsHistoricDistrict(info.isHistoricDistrict);
        }
        if (typeof info.isAlleyLot === 'boolean') {
          setIsAlleyLot(info.isAlleyLot);
        }
        if (typeof info.isCFAJurisdiction === 'boolean') {
          setIsCFAJurisdiction(info.isCFAJurisdiction);
        }
        if (info.lotArea) {
          setProposedLotArea(info.lotArea.toString());
        }
      } else {
        alert("Could not retrieve PropertyQuest data for this address.");
      }
    } catch (err: any) {
      alert("Error querying PropertyQuest: " + err.message);
    } finally {
      setLookingUpAddress(false);
    }
  };

  useEffect(() => {
    // Fetch zoning library
    fetch('/api/zoning-library')
      .then(res => res.json())
      .then(data => {
        setLibraryData(data);
        setLoadingLibrary(false);
      })
      .catch(err => {
        console.error("Failed to load library:", err);
        setLoadingLibrary(false);
      });

    // Load saved projects from localStorage
    const stored = localStorage.getItem('dc_zoning_saved_projects');
    if (stored) {
      try {
        setSavedProjects(JSON.parse(stored));
      } catch (e) {
        console.error(e);
      }
    }
  }, []);

  const runAnalysis = async () => {
    setAnalyzing(true);
    try {
      const payload = {
        projectName,
        projectType,
        location,
        zoningDistrict,
        isAlleyLot,
        isHistoricDistrict,
        isCFAJurisdiction,
        proposedHeight: parseFloat(proposedHeight) || 0,
        proposedStories: parseInt(proposedStories) || 0,
        proposedLotArea: parseFloat(proposedLotArea) || 0,
        proposedLotOccupancy: parseFloat(proposedLotOccupancy) || 0,
        proposedFAR: parseFloat(proposedFAR) || 0,
        proposedFrontYard: parseFloat(proposedFrontYard) || 0,
        proposedRearYard: parseFloat(proposedRearYard) || 0,
        proposedSideYard: parseFloat(proposedSideYard) || 0,
        proposedPerviousSurface: parseFloat(proposedPerviousSurface) || 0,
        proposedParking: parseInt(proposedParking) || 0,
        proposedPenthouse: `${proposedPenthouseHeight} ft height, setback ratio ${proposedPenthouseSetback}`
      };

      const res = await fetch('/api/zoning-analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.success) {
        setAnalysisResult(data.analysis);
      } else {
        alert("Analysis error: " + data.error);
      }
    } catch (err: any) {
      alert("Network error: " + err.message);
    } finally {
      setAnalyzing(false);
    }
  };

  const saveCurrentProject = () => {
    if (!analysisResult) return;
    const newProj: SavedProject = {
      id: Date.now().toString(),
      timestamp: new Date().toLocaleDateString() + ' ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      projectName,
      projectType,
      location,
      zoningDistrict,
      analysis: analysisResult
    };
    const updated = [newProj, ...savedProjects];
    setSavedProjects(updated);
    localStorage.setItem('dc_zoning_saved_projects', JSON.stringify(updated));
    alert("Project zoning report saved successfully!");
  };

  const deleteSavedProject = (id: string) => {
    const updated = savedProjects.filter(p => p.id !== id);
    setSavedProjects(updated);
    localStorage.setItem('dc_zoning_saved_projects', JSON.stringify(updated));
  };

  const askAiAssistant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiQuestion.trim()) return;
    setAskingAi(true);
    try {
      const res = await fetch('/api/zoning-query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: aiQuestion, district: zoningDistrict })
      });
      const data = await res.json();
      setAiAnswer(data.answer || "No answer received.");
    } catch (err: any) {
      setAiAnswer("Error communicating with AI Assistant: " + err.message);
    } finally {
      setAskingAi(false);
    }
  };

  const currentDistrictInfo = libraryData[zoningDistrict] || {
    name: zoningDistrict,
    description: "District description not immediately loaded.",
    maxHeight: { limit: 40, unit: "ft", stories: 3 },
    minLotArea: { limit: 2000, unit: "sq ft" },
    minLotWidth: { limit: 20, unit: "ft" },
    maxLotOccupancy: { limit: 60, unit: "%" },
    maxFAR: { limit: 1.8, unit: "FAR" },
    minFrontYard: { limit: 0, unit: "ft" },
    minRearYard: { limit: 20, unit: "ft" },
    minSideYard: { limit: 0, unit: "ft" },
    minPerviousSurface: { limit: 20, unit: "%" },
    parking: { limit: 1, unit: "space" },
    penthouse: { maxHeight: 10, maxStories: 1, setbackRatio: 1 },
    alleyLot: { allowed: true, notes: "Subject to standards." },
    hprbTrigger: "Check local historic district maps.",
    dcmrReference: "Title 11 DCMR"
  };

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col font-sans selection:bg-emerald-500 selection:text-white">
      {/* Top Banner & Header */}
      <header className="bg-slate-950 border-b border-slate-800 sticky top-0 z-50 shadow-md">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="bg-emerald-600 p-2.5 rounded-xl shadow-lg shadow-emerald-900/30 flex items-center justify-center">
              <Building2 className="w-6 h-6 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold tracking-tight text-white">DC Zoning Pro</h1>
                <span className="bg-emerald-500/10 text-emerald-400 text-xs px-2 py-0.5 rounded-full font-medium border border-emerald-500/20">
                  Title 11 DCMR
                </span>
              </div>
              <p className="text-xs text-slate-400">Architectural Zoning Analysis & Code Compliance Checker for Washington, DC</p>
            </div>
          </div>

          <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800">
            <button
              onClick={() => setActiveTab('analyzer')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                activeTab === 'analyzer' 
                  ? 'bg-emerald-600 text-white shadow-md' 
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              <Scale className="w-4 h-4" />
              Zoning Analyzer
            </button>
            <button
              onClick={() => setActiveTab('library')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                activeTab === 'library' 
                  ? 'bg-emerald-600 text-white shadow-md' 
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              <BookOpen className="w-4 h-4" />
              Code Library
            </button>
            <button
              onClick={() => setActiveTab('assistant')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                activeTab === 'assistant' 
                  ? 'bg-emerald-600 text-white shadow-md' 
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              AI Code Q&A
            </button>
            <button
              onClick={() => setActiveTab('saved')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                activeTab === 'saved' 
                  ? 'bg-emerald-600 text-white shadow-md' 
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              <Bookmark className="w-4 h-4" />
              Saved ({savedProjects.length})
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-6">
        
        {/* TAB 1: ANALYZER */}
        {activeTab === 'analyzer' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Input Form Column */}
            <div className="lg:col-span-5 space-y-6">
              <div className="bg-slate-950 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-5">
                <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                  <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                    <Compass className="w-5 h-5 text-emerald-400" />
                    Project & Site Parameters
                  </h2>
                  <span className="text-xs text-slate-400">DC Office of Zoning Standards</span>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 uppercase tracking-wider mb-1.5">Project Name</label>
                    <input
                      type="text"
                      value={projectName}
                      onChange={(e) => setProjectName(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500 transition-colors"
                      placeholder="e.g. 14th St Mixed-Use"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 uppercase tracking-wider mb-1.5">Project Type</label>
                      <select
                        value={projectType}
                        onChange={(e) => setProjectType(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500 transition-colors"
                      >
                        <option value="Single Family">Single Family</option>
                        <option value="Multi-Family / Flat">Multi-Family / Flat</option>
                        <option value="Row House / Townhome">Row House</option>
                        <option value="Commercial / Mixed-Use">Commercial / Mixed-Use</option>
                        <option value="Apartment Building">Apartment Building</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-300 uppercase tracking-wider mb-1.5">Zoning District</label>
                      <select
                        value={zoningDistrict}
                        onChange={(e) => setZoningDistrict(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2.5 text-sm text-emerald-400 font-semibold focus:outline-none focus:border-emerald-500 transition-colors"
                      >
                        {Object.keys(libraryData).length > 0 ? (
                          Object.keys(libraryData).map(k => (
                            <option key={k} value={k}>{k} - {libraryData[k].name.split('(')[1]?.replace(')', '') || k}</option>
                          ))
                        ) : (
                          <>
                            <option value="R-3">R-3 (Row House)</option>
                            <option value="MU-4">MU-4 (Mixed-Use)</option>
                            <option value="RF-1">RF-1 (Flat)</option>
                            <option value="RA-2">RA-2 (Apartment)</option>
                          </>
                        )}
                      </select>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-medium text-slate-300 uppercase tracking-wider">Project Address / Location</label>
                      <a 
                        href="https://propertyquest.dc.gov/" 
                        target="_blank" 
                        rel="noreferrer"
                        className="text-[11px] text-emerald-400 hover:underline flex items-center gap-1 font-medium"
                      >
                        PropertyQuest.dc.gov <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <MapPin className="absolute left-3 top-3 w-4 h-4 text-slate-500" />
                        <input
                          type="text"
                          value={location}
                          onChange={(e) => setLocation(e.target.value)}
                          className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-9 pr-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500 transition-colors"
                          placeholder="e.g. 1425 14th St NW, Washington, DC"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={lookupPropertyQuest}
                        disabled={lookingUpAddress}
                        className="bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2.5 rounded-xl text-xs font-semibold shadow-lg shadow-emerald-900/30 flex items-center gap-1.5 transition-all shrink-0 disabled:opacity-50"
                        title="Query DC PropertyQuest for zoning, historic status, and lot area"
                      >
                        {lookingUpAddress ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                        Lookup Data
                      </button>
                    </div>

                    {propertyQuestData && (
                      <div className="mt-3 bg-emerald-950/30 border border-emerald-500/30 rounded-xl p-3 text-xs space-y-2">
                        <div className="flex items-center justify-between text-emerald-300 font-semibold border-b border-emerald-500/20 pb-1">
                          <span>PropertyQuest Verified Data</span>
                          <span className="font-mono text-[10px] text-emerald-400">Sq: {propertyQuestData.square} | Lot: {propertyQuestData.lot}</span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-slate-300 pt-1">
                          <div className="flex items-center justify-between col-span-2 bg-emerald-900/20 px-2.5 py-1.5 rounded-lg border border-emerald-500/20">
                            <span>Suggested Zone: <strong className="text-emerald-400 font-mono">{propertyQuestData.zoningDistrict}</strong></span>
                            <button
                              type="button"
                              onClick={() => setZoningDistrict(propertyQuestData.zoningDistrict)}
                              className="text-[11px] bg-emerald-600 hover:bg-emerald-500 text-white px-2.5 py-1 rounded font-medium transition-colors"
                            >
                              Apply Zone
                            </button>
                          </div>
                          <div>Lot Area: <strong className="text-white font-mono">{propertyQuestData.lotArea} sf</strong></div>
                          <div>Frontage: <strong className="text-white font-mono">{propertyQuestData.frontage || 'N/A'} ft</strong></div>
                          <div className="col-span-2">
                            Historic: <strong className={propertyQuestData.isHistoricDistrict ? "text-amber-300" : "text-slate-400"}>
                              {propertyQuestData.isHistoricDistrict ? (propertyQuestData.historicName || "Yes (Historic District)") : "None"}
                            </strong>
                          </div>
                          <div className="col-span-2">
                            CFA Jurisdiction: <strong className={propertyQuestData.isCFAJurisdiction ? "text-amber-300" : "text-slate-400"}>
                              {propertyQuestData.isCFAJurisdiction ? (propertyQuestData.cfaDetails || "Yes (Commission of Fine Arts Area)") : "None"}
                            </strong>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Special Condition Checkboxes */}
                  <div className="grid grid-cols-3 gap-2.5 pt-2">
                    <label className={`flex flex-col p-2.5 rounded-xl border cursor-pointer transition-all ${isAlleyLot ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-200' : 'bg-slate-900 border-slate-800 text-slate-300'}`}>
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={isAlleyLot}
                          onChange={(e) => setIsAlleyLot(e.target.checked)}
                          className="rounded border-slate-700 text-emerald-600 focus:ring-emerald-500"
                        />
                        <span className="text-xs font-medium">Alley Lot</span>
                      </div>
                    </label>

                    <label className={`flex flex-col p-2.5 rounded-xl border cursor-pointer transition-all ${isHistoricDistrict ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-200' : 'bg-slate-900 border-slate-800 text-slate-300'}`}>
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={isHistoricDistrict}
                          onChange={(e) => setIsHistoricDistrict(e.target.checked)}
                          className="rounded border-slate-700 text-emerald-600 focus:ring-emerald-500"
                        />
                        <span className="text-xs font-medium">Historic</span>
                      </div>
                    </label>

                    <label className={`flex flex-col p-2.5 rounded-xl border cursor-pointer transition-all ${isCFAJurisdiction ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-200' : 'bg-slate-900 border-slate-800 text-slate-300'}`}>
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={isCFAJurisdiction}
                          onChange={(e) => setIsCFAJurisdiction(e.target.checked)}
                          className="rounded border-slate-700 text-emerald-600 focus:ring-emerald-500"
                        />
                        <span className="text-xs font-medium">CFA Review</span>
                      </div>
                    </label>
                  </div>

                  {/* Proposed Building Metrics */}
                  <div className="border-t border-slate-800 pt-4 space-y-3">
                    <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-emerald-400" />
                      Proposed Building Dimensions
                    </h3>

                    <div className="grid grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">Height (ft)</label>
                        <input
                          type="number"
                          value={proposedHeight}
                          onChange={(e) => setProposedHeight(e.target.value)}
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-sm text-white focus:border-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">Stories</label>
                        <input
                          type="number"
                          value={proposedStories}
                          onChange={(e) => setProposedStories(e.target.value)}
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-sm text-white focus:border-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">Lot Area (sf)</label>
                        <input
                          type="number"
                          value={proposedLotArea}
                          onChange={(e) => setProposedLotArea(e.target.value)}
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-sm text-white focus:border-emerald-500"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">Occupancy (%)</label>
                        <input
                          type="number"
                          value={proposedLotOccupancy}
                          onChange={(e) => setProposedLotOccupancy(e.target.value)}
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-sm text-white focus:border-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">FAR</label>
                        <input
                          type="number"
                          step="0.1"
                          value={proposedFAR}
                          onChange={(e) => setProposedFAR(e.target.value)}
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-sm text-white focus:border-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">Rear Yard (ft)</label>
                        <input
                          type="number"
                          value={proposedRearYard}
                          onChange={(e) => setProposedRearYard(e.target.value)}
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-sm text-white focus:border-emerald-500"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">Front Yard (ft)</label>
                        <input
                          type="number"
                          value={proposedFrontYard}
                          onChange={(e) => setProposedFrontYard(e.target.value)}
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-sm text-white focus:border-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">Pervious (%)</label>
                        <input
                          type="number"
                          value={proposedPerviousSurface}
                          onChange={(e) => setProposedPerviousSurface(e.target.value)}
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-sm text-white focus:border-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">Parking Spaces</label>
                        <input
                          type="number"
                          value={proposedParking}
                          onChange={(e) => setProposedParking(e.target.value)}
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-sm text-white focus:border-emerald-500"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">Penthouse Height (ft)</label>
                        <input
                          type="text"
                          value={proposedPenthouseHeight}
                          onChange={(e) => setProposedPenthouseHeight(e.target.value)}
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-sm text-white focus:border-emerald-500"
                          placeholder="e.g. 10"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">Penthouse Setback Ratio</label>
                        <input
                          type="text"
                          value={proposedPenthouseSetback}
                          onChange={(e) => setProposedPenthouseSetback(e.target.value)}
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-sm text-white focus:border-emerald-500"
                          placeholder="e.g. 1:1"
                        />
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={runAnalysis}
                    disabled={analyzing}
                    className="w-full mt-4 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-semibold py-3 px-4 rounded-xl shadow-lg shadow-emerald-900/40 flex items-center justify-center gap-2 transition-all transform active:scale-[0.99] disabled:opacity-50"
                  >
                    {analyzing ? (
                      <>
                        <RefreshCw className="w-5 h-5 animate-spin" />
                        Analyzing Title 11 DCMR Code...
                      </>
                    ) : (
                      <>
                        <Scale className="w-5 h-5" />
                        Run DC Zoning Compliance Check
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* District Quick Info Card */}
              <div className="bg-slate-950 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-emerald-400">District Standard Summary: {zoningDistrict}</h4>
                  <span className="text-xs text-slate-400 font-mono">{currentDistrictInfo.dcmrReference}</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{currentDistrictInfo.description}</p>
                <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-slate-800/80">
                  <div className="bg-slate-900 p-2 rounded-lg">
                    <span className="text-slate-400 block text-[10px]">Max Height</span>
                    <span className="font-semibold text-white">{currentDistrictInfo.maxHeight?.limit} ft ({currentDistrictInfo.maxHeight?.stories} stories)</span>
                  </div>
                  <div className="bg-slate-900 p-2 rounded-lg">
                    <span className="text-slate-400 block text-[10px]">Max FAR</span>
                    <span className="font-semibold text-white">{currentDistrictInfo.maxFAR?.limit} {currentDistrictInfo.maxFAR?.unit}</span>
                  </div>
                  <div className="bg-slate-900 p-2 rounded-lg">
                    <span className="text-slate-400 block text-[10px]">Max Lot Occupancy</span>
                    <span className="font-semibold text-white">{currentDistrictInfo.maxLotOccupancy?.limit}%</span>
                  </div>
                  <div className="bg-slate-900 p-2 rounded-lg">
                    <span className="text-slate-400 block text-[10px]">Min Rear Yard</span>
                    <span className="font-semibold text-white">{currentDistrictInfo.minRearYard?.limit} ft</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Analysis Report Column */}
            <div className="lg:col-span-7 space-y-6">
              {analysisResult ? (
                <div className="bg-slate-950 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-6">
                  {/* Report Header */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-5">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-xl font-bold text-white">{projectName}</h2>
                        <span className={`text-xs px-2.5 py-1 rounded-full font-bold uppercase tracking-wider ${
                          analysisResult.overallStatus === 'Compliant' 
                            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' 
                            : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                        }`}>
                          {analysisResult.overallStatus}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-1">{location} • District: <strong className="text-emerald-400">{zoningDistrict}</strong></p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={saveCurrentProject}
                        className="bg-slate-800 hover:bg-slate-700 text-slate-200 px-3.5 py-2 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors border border-slate-700"
                      >
                        <Bookmark className="w-3.5 h-3.5 text-emerald-400" />
                        Save Report
                      </button>
                      <button
                        onClick={() => window.print()}
                        className="bg-slate-800 hover:bg-slate-700 text-slate-200 px-3.5 py-2 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors border border-slate-700"
                      >
                        <Download className="w-3.5 h-3.5 text-emerald-400" />
                        Export
                      </button>
                    </div>
                  </div>

                  {/* Executive Summary */}
                  <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-4">
                    <h3 className="text-xs font-semibold text-emerald-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                      <Info className="w-4 h-4" />
                      Executive Zoning Summary
                    </h3>
                    <p className="text-sm text-slate-300 leading-relaxed">{analysisResult.summary}</p>
                  </div>

                  {/* Compliance Parameters Table */}
                  <div className="space-y-3">
                    <h3 className="text-xs font-semibold text-slate-300 uppercase tracking-wider">Parameter Compliance Matrix</h3>
                    <div className="border border-slate-800 rounded-xl overflow-hidden">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-slate-900 text-slate-400 text-xs uppercase tracking-wider border-b border-slate-800">
                            <th className="py-3 px-4 font-semibold">Parameter</th>
                            <th className="py-3 px-4 font-semibold">Allowed (DCMR)</th>
                            <th className="py-3 px-4 font-semibold">Proposed</th>
                            <th className="py-3 px-4 font-semibold">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/60 text-sm">
                          {analysisResult.parameters.map((param, idx) => (
                            <tr key={idx} className="hover:bg-slate-900/40 transition-colors">
                              <td className="py-3.5 px-4 font-medium text-white">
                                <div>{param.name}</div>
                                <div className="text-[11px] text-slate-400 font-normal mt-0.5">{param.note}</div>
                              </td>
                              <td className="py-3.5 px-4 text-slate-300 font-mono text-xs">{param.allowed}</td>
                              <td className="py-3.5 px-4 text-slate-200 font-mono text-xs font-semibold">{param.proposed}</td>
                              <td className="py-3.5 px-4">
                                {param.status === 'Pass' && (
                                  <span className="inline-flex items-center gap-1 bg-emerald-500/10 text-emerald-400 text-xs px-2.5 py-1 rounded-full font-medium border border-emerald-500/20">
                                    <CheckCircle2 className="w-3.5 h-3.5" /> Pass
                                  </span>
                                )}
                                {param.status === 'Fail' && (
                                  <span className="inline-flex items-center gap-1 bg-rose-500/10 text-rose-400 text-xs px-2.5 py-1 rounded-full font-medium border border-rose-500/20">
                                    <XCircle className="w-3.5 h-3.5" /> Fail
                                  </span>
                                )}
                                {param.status === 'Warning' && (
                                  <span className="inline-flex items-center gap-1 bg-amber-500/10 text-amber-400 text-xs px-2.5 py-1 rounded-full font-medium border border-amber-500/20">
                                    <AlertTriangle className="w-3.5 h-3.5" /> Warning
                                  </span>
                                )}
                                {param.status === 'N/A' && (
                                  <span className="inline-flex items-center gap-1 bg-slate-800 text-slate-400 text-xs px-2.5 py-1 rounded-full font-medium">
                                    N/A
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Special Considerations: HPRB & Alley */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                      <h4 className="text-xs font-semibold text-emerald-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                        <ShieldAlert className="w-4 h-4" />
                        HPRB / Historic Preservation
                      </h4>
                      <p className="text-xs text-slate-300 leading-relaxed">{analysisResult.hprbNotes}</p>
                    </div>

                    <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                      <h4 className="text-xs font-semibold text-emerald-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                        <Compass className="w-4 h-4" />
                        Alley Lot Status
                      </h4>
                      <p className="text-xs text-slate-300 leading-relaxed">{analysisResult.alleyLotNotes}</p>
                    </div>
                  </div>

                  {/* Architect Recommendations */}
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2">
                    <h4 className="text-xs font-semibold text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4" />
                      Zoning Relief & Architect Recommendations
                    </h4>
                    <ul className="space-y-1.5 text-xs text-slate-300">
                      {analysisResult.recommendations.map((rec, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <ChevronRight className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                          <span>{rec}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              ) : (
                <div className="bg-slate-950 border border-slate-800 rounded-2xl p-12 text-center flex flex-col items-center justify-center space-y-4 shadow-xl min-h-[500px]">
                  <div className="bg-emerald-500/10 p-4 rounded-full border border-emerald-500/20 text-emerald-400">
                    <Scale className="w-10 h-10" />
                  </div>
                  <div className="max-w-md space-y-2">
                    <h3 className="text-lg font-bold text-white">Ready for Zoning Analysis</h3>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Configure your project specifications and proposed building dimensions on the left panel, then click <strong className="text-emerald-400">Run DC Zoning Compliance Check</strong> to verify compliance against Title 11 DCMR.
                    </p>
                  </div>
                  <button
                    onClick={runAnalysis}
                    className="mt-2 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold py-2.5 px-6 rounded-xl shadow-lg shadow-emerald-900/30 text-sm transition-all"
                  >
                    Run Sample Analysis Now
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: CODE LIBRARY */}
        {activeTab === 'library' && (
          <div className="space-y-6">
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 bg-slate-950 border border-slate-800 rounded-2xl p-6 shadow-xl">
              <div>
                <h2 className="text-xl font-bold text-white flex items-center gap-2">
                  <BookOpen className="w-6 h-6 text-emerald-400" />
                  DC Zoning Code Library (Title 11 DCMR)
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Comprehensive zoning district criteria for Washington, DC architectural projects. Based on official DC Office of Zoning standards.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <a
                  href="https://handbook.dcoz.dc.gov/"
                  target="_blank"
                  rel="noreferrer"
                  className="bg-slate-800 hover:bg-slate-700 text-emerald-400 border border-emerald-500/30 px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors shadow-lg shrink-0"
                >
                  <BookOpen className="w-4 h-4" />
                  DC Zoning Handbook (DCOZ)
                </a>
                <a
                  href="https://encodeplus.hflip.co/washington-dc-dcmr#page/1"
                  target="_blank"
                  rel="noreferrer"
                  className="bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors shadow-lg shadow-emerald-900/30 shrink-0"
                >
                  <ExternalLink className="w-4 h-4" />
                  Open Official DCMR Code Book
                </a>
              </div>
            </div>

            {loadingLibrary ? (
              <div className="text-center py-20 text-slate-400">Loading code library...</div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {Object.entries(libraryData).map(([key, zone]) => (
                  <div key={key} className="bg-slate-950 border border-slate-800 rounded-2xl p-6 shadow-xl flex flex-col justify-between space-y-4 hover:border-emerald-500/50 transition-all">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="bg-emerald-500/10 text-emerald-400 text-xs px-3 py-1 rounded-full font-bold border border-emerald-500/20">
                          {key}
                        </span>
                        <span className="text-xs font-mono text-slate-400">{zone.dcmrReference}</span>
                      </div>
                      <h3 className="text-base font-bold text-white">{zone.name}</h3>
                      <p className="text-xs text-slate-300 leading-relaxed">{zone.description}</p>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs pt-3 border-t border-slate-800/80">
                      <div className="bg-slate-900 p-2.5 rounded-xl">
                        <span className="text-slate-400 block text-[10px] uppercase">Max Height</span>
                        <span className="font-semibold text-white">{zone.maxHeight.limit} {zone.maxHeight.unit} ({zone.maxHeight.stories} stories)</span>
                      </div>
                      <div className="bg-slate-900 p-2.5 rounded-xl">
                        <span className="text-slate-400 block text-[10px] uppercase">Max FAR</span>
                        <span className="font-semibold text-white">{zone.maxFAR.limit} {zone.maxFAR.unit}</span>
                      </div>
                      <div className="bg-slate-900 p-2.5 rounded-xl">
                        <span className="text-slate-400 block text-[10px] uppercase">Max Lot Occupancy</span>
                        <span className="font-semibold text-white">{zone.maxLotOccupancy.limit}%</span>
                      </div>
                      <div className="bg-slate-900 p-2.5 rounded-xl">
                        <span className="text-slate-400 block text-[10px] uppercase">Min Rear Yard</span>
                        <span className="font-semibold text-white">{zone.minRearYard.limit} ft</span>
                      </div>
                    </div>

                    <div className="pt-2 flex items-center justify-between">
                      <button
                        onClick={() => {
                          setZoningDistrict(key);
                          setActiveTab('analyzer');
                        }}
                        className="w-full bg-slate-900 hover:bg-emerald-600 hover:text-white text-slate-300 font-semibold py-2 px-3 rounded-xl text-xs transition-all flex items-center justify-center gap-1.5 border border-slate-700"
                      >
                        <Scale className="w-3.5 h-3.5" />
                        Use in Analyzer
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: AI CODE ASSISTANT Q&A */}
        {activeTab === 'assistant' && (
          <div className="max-w-4xl mx-auto space-y-6">
            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
              <div className="flex items-center gap-3">
                <div className="bg-emerald-600 p-2.5 rounded-xl text-white">
                  <Sparkles className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-white">DC Zoning AI Code Assistant</h2>
                  <p className="text-xs text-slate-400">Ask complex questions regarding Title 11 DCMR, BZA special exceptions, height measurement rules, penthouse setbacks, and historic preservation.</p>
                </div>
              </div>

              <form onSubmit={askAiAssistant} className="space-y-3 pt-2">
                <textarea
                  rows={3}
                  value={aiQuestion}
                  onChange={(e) => setAiQuestion(e.target.value)}
                  placeholder="e.g. What are the penthouse setback requirements for an MU-4 mixed-use building in Washington DC? Can I build a cellar unit as an accessory apartment?"
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl p-3.5 text-sm text-white focus:outline-none focus:border-emerald-500 transition-colors"
                />
                <div className="flex justify-between items-center">
                  <span className="text-xs text-slate-500">Powered by Gemini AI & Title 11 DCMR knowledge base</span>
                  <button
                    type="submit"
                    disabled={askingAi}
                    className="bg-emerald-600 hover:bg-emerald-500 text-white font-semibold py-2.5 px-6 rounded-xl text-xs shadow-lg shadow-emerald-900/30 transition-all flex items-center gap-2"
                  >
                    {askingAi ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                    Ask Zoning Expert
                  </button>
                </div>
              </form>
            </div>

            {aiAnswer && (
              <div className="bg-slate-950 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-3">
                <h3 className="text-xs font-semibold text-emerald-400 uppercase tracking-wider flex items-center gap-2">
                  <HelpCircle className="w-4 h-4" />
                  AI Zoning Expert Response
                </h3>
                <div className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap bg-slate-900/60 p-4 rounded-xl border border-slate-800">
                  {aiAnswer}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: SAVED PROJECTS */}
        {activeTab === 'saved' && (
          <div className="space-y-6">
            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-6 shadow-xl flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-white flex items-center gap-2">
                  <Bookmark className="w-6 h-6 text-emerald-400" />
                  Saved Zoning Reports
                </h2>
                <p className="text-xs text-slate-400 mt-1">Access your previously saved Washington DC project compliance analyses.</p>
              </div>
              <span className="bg-emerald-500/10 text-emerald-400 text-xs px-3 py-1 rounded-full font-bold border border-emerald-500/20">
                {savedProjects.length} Saved Projects
              </span>
            </div>

            {savedProjects.length === 0 ? (
              <div className="bg-slate-950 border border-slate-800 rounded-2xl p-16 text-center text-slate-400">
                <Bookmark className="w-12 h-12 mx-auto mb-3 opacity-30" />
                <p className="text-sm">No saved zoning reports yet. Run an analysis and click 'Save Report'.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {savedProjects.map((proj) => (
                  <div key={proj.id} className="bg-slate-950 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4 hover:border-emerald-500/40 transition-all">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-emerald-400 font-mono font-semibold">{proj.timestamp}</span>
                      <button
                        onClick={() => deleteSavedProject(proj.id)}
                        className="text-slate-500 hover:text-rose-400 transition-colors"
                        title="Delete Report"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div>
                      <h3 className="text-lg font-bold text-white">{proj.projectName}</h3>
                      <p className="text-xs text-slate-400">{proj.location} • <strong className="text-emerald-400">{proj.zoningDistrict}</strong></p>
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-slate-800">
                      <span className={`text-xs px-2.5 py-1 rounded-full font-bold ${
                        proj.analysis.overallStatus === 'Compliant' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                      }`}>
                        {proj.analysis.overallStatus}
                      </span>
                      <button
                        onClick={() => {
                          setProjectName(proj.projectName);
                          setProjectType(proj.projectType);
                          setLocation(proj.location);
                          setZoningDistrict(proj.zoningDistrict);
                          setAnalysisResult(proj.analysis);
                          setActiveTab('analyzer');
                        }}
                        className="bg-emerald-600 hover:bg-emerald-500 text-white px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors"
                      >
                        Load Report
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

      </main>

      {/* Footer */}
      <footer className="bg-slate-950 border-t border-slate-800 py-6 mt-12">
        <div className="max-w-7xl mx-auto px-4 text-center text-xs text-slate-500 space-y-1">
          <p>DC Zoning Analysis & Compliance Pro • Built for Washington, DC Architects & Urban Planners</p>
          <p>References Title 11 DCMR (DC Municipal Regulations) & Office of Zoning Guidelines.</p>
        </div>
      </footer>
    </div>
  );
}
