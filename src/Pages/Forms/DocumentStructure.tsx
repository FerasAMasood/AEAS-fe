// src/pages/DocumentEditor.tsx
import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { Link, useParams } from "react-router-dom";
import {
  fetchDocumentByReportId,
  listSections,
  createSection,
  updateSection,
  deleteSection,
  setSectionOrder,
  addSubsection,
  updateSubsection,
  deleteSubsection,
  setSubsectionOrder,
  moveSubsectionSection,
  analyzeDeviceCategoryAnalysis,
  storeDeviceCategoryAnalysis,
  DocumentSection,
  DocumentSubsection,
  SubsectionType,
} from "../../api";
import RichEditor from "../../Components/RichEditor";
import { useNotification } from "../../contexts/NotificationContext";
import PageTitle from "../../Components/PageTitle";
import { api } from "../../api";
import { getApiBaseUrl, getApiUrl } from "../../utils/apiConfig";
import { getAuthToken } from "../../utils/auth";
import htmlToPdfmake from 'html-to-pdfmake';
import html2canvas from 'html2canvas';
import pdfMake, { hasRobotoFonts } from '../../utils/pdfmakeConfig';
import type { Content, ContentTable } from 'pdfmake/interfaces';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import Plot from 'react-plotly.js';
import { SubsectionStrategyManager } from './subsectionStrategies';
import EUIECIEquations from '../../Components/EUIECIEquations';
import { FaPaperPlane, FaStop, FaCopy } from 'react-icons/fa';

type DeviceGroupRow = {
  deviceKey: string;
  power: number;
  operationHours: number;
  totalConsumption: number;
  quantity: number;
  voltage: number | null;
  currentAmps: number | null;
  powerFactor: number | null;
};

function isCoolingRoomCategoryName(name: string | undefined | null): boolean {
  return Boolean(name && name.toLowerCase().includes('cooling room'));
}

/** Worked example from first row with V/I/PF: P_kW = (V×I×PF)/1000, E_kWh = P_kW × operating hours. */
type CoolingRoomEquationSample = {
  v: number;
  i: number;
  pf: number;
  powerKw: number;
  opHours: number;
  energyKwh: number;
};

function getCoolingRoomEquationSample(rows: DeviceGroupRow[]): CoolingRoomEquationSample | null {
  for (const row of rows) {
    const v = row.voltage;
    const i = row.currentAmps;
    const pf = row.powerFactor;
    if (
      v == null ||
      i == null ||
      pf == null ||
      !Number.isFinite(v) ||
      !Number.isFinite(i) ||
      !Number.isFinite(pf) ||
      v <= 0 ||
      i <= 0 ||
      pf <= 0
    ) {
      continue;
    }
    const opHours = row.operationHours;
    if (!Number.isFinite(opHours) || opHours < 0) {
      continue;
    }
    const powerW = v * i * pf;
    const powerKw = powerW / 1000;
    const energyKwh = powerKw * opHours;
    return { v, i, pf, powerKw, opHours, energyKwh };
  }
  return null;
}

function formatEquationNumber(value: number, fractionDigits: number): string {
  return value.toLocaleString(undefined, {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
}

/** Aggregated HVAC row by air-conditioner capacity (ton), derived from property devices. */
type HvacConsumptionAggRow = {
  capacityLabel: string;
  quantity: number;
  operationHours: number;
  consumptionKwh: number;
  percentage: number;
};

function isHvacCategoryLabel(categoryLabel: string): boolean {
  const L = categoryLabel.toLowerCase();
  return L.includes('hvac') || L.includes('havac');
}

/**
 * Derive capacity bucket: numeric ton from "1.5 ton", description "2", device key, or Fault/Other.
 */
function parseHvacCapacityTonLabel(device: {
  description?: string | null;
  device?: { lookup_value?: string };
  device_key?: string;
}): string {
  const desc = String(device.description ?? '').trim();
  const name = String(device.device?.lookup_value ?? device.device_key ?? '');
  const combined = `${desc} ${name}`.toLowerCase();
  if (/\bfault\b/i.test(desc) || /\bfault\b/i.test(name)) {
    return 'Fault';
  }
  const tonMatch = combined.match(/(\d+(?:\.\d+)?)\s*tons?\b/);
  if (tonMatch) {
    const n = parseFloat(tonMatch[1]);
    return Number.isFinite(n) ? String(n) : 'Other';
  }
  const onlyNum = desc.match(/^(\d+(?:\.\d+)?)\s*$/);
  if (onlyNum) {
    const n = parseFloat(onlyNum[1]);
    if (Number.isFinite(n) && n > 0 && n <= 30) {
      return String(n);
    }
  }
  const key = String(device.device_key ?? '').trim();
  if (/^\d+(\.\d+)?$/.test(key)) {
    return key;
  }
  return 'Other';
}

function compareHvacCapacityLabels(a: string, b: string): number {
  const rank = (s: string) => {
    const L = s.toLowerCase();
    if (L === 'fault') return { t: 2, n: 0 };
    if (L === 'other') return { t: 3, n: 0 };
    const v = parseFloat(s);
    if (Number.isFinite(v) && /^\d+(\.\d+)?$/.test(s.trim())) {
      return { t: 0, n: v };
    }
    return { t: 1, n: 0, s: L };
  };
  const ra = rank(a);
  const rb = rank(b);
  if (ra.t !== rb.t) return ra.t - rb.t;
  if (ra.t === 0 && rb.t === 0) return ra.n - rb.n;
  if (ra.t === 1 && rb.t === 1) return (ra.s || '').localeCompare(rb.s || '');
  return 0;
}

function formatHvacCapacityDisplay(label: string): string {
  if (label === 'Fault' || label === 'Other') return label;
  const v = parseFloat(label);
  if (!Number.isFinite(v)) return label;
  return Number.isInteger(v) ? String(v) : String(v);
}

type RenderDeviceCategoryParams = {
  categoryId: number;
  categoryName?: string;
  subsection?: DocumentSubsection;
  showAnalysisText?: boolean;
  onOpenAnalysisModal?: () => void;
};

// pdfmake is configured in src/utils/pdfmakeConfig.ts
// Fonts are initialized there, including Roboto if available

/** Default content for the PF Factor Correction subsection (rewritten for clarity, same meaning and data). */
const DEFAULT_PF_FACTOR_CORRECTION_HTML = '<p>When the power factor (PF) falls below 92%, a significant portion of the consumed energy is reactive power. This leads to higher current draw for the same active power and results in a monthly penalty imposed by the electricity company. The site has an average PF of around 88%; in previous years it has dropped below this and can reach as low as 31% to 72%. Improving the power factor by installing a capacitor bank is therefore recommended. The capacitor bank compensates for the reactive power required by the electrical system and reduces reactive power demand. Two options are proposed: installing capacitors based on the average PF or on the minimum PF, as detailed in the following sections.</p>';

/** Table: Electricity Consumption and Power Factor (from PF correction report). */
const PF_POWER_FACTOR_TABLE_ROWS: Array<{ month: string; p: number; q: number; s: number; pf: number }> = [
  { month: 'Jul - 2023', p: 29015, q: 12227, s: 31486.02474, pf: 0.921519952 },
  { month: 'August', p: 25019, q: 9673, s: 26823.81945, pf: 0.932715792 },
  { month: 'September', p: 24007, q: 9886, s: 25962.83969, pf: 0.924667728 },
  { month: 'October', p: 13113, q: 5855, s: 14360.77275, pf: 0.913112423 },
  { month: 'November', p: 8781, q: 5086, s: 10147.57887, pf: 0.865329564 },
  { month: 'December', p: 11780, q: 6514, s: 13461.07707, pf: 0.875115708 },
  { month: 'January', p: 9190, q: 4536, s: 10248.48262, pf: 0.896718113 },
  { month: 'February', p: 13427, q: 7049, s: 15164.8518, pf: 0.885402652 },
  { month: 'March', p: 7770, q: 3765, s: 8634.125607, pf: 0.899917415 },
  { month: 'April', p: 9428, q: 4624, s: 10500.88377, pf: 0.897829193 },
  { month: 'May', p: 10940, q: 8005, s: 13555.94427, pf: 0.807026038 },
  { month: 'Jun - 2024', p: 28700, q: 21305, s: 35743.43331, pf: 0.802944691 },
  { month: 'Total', p: 191170, q: 98525, s: 216089.834, pf: 0.885191606 },
];

export default function DocumentEditor() {
  const { showNotification } = useNotification();
  const { report_id } = useParams<{ report_id?: string }>();
  const reportId = report_id ? Number(report_id) : null;
  
  // Debug: Log reportId
  console.log('reportId from URL:', reportId, 'report_id param:', report_id);
  const [doc, setDoc] = useState<any>(null);
  const [sections, setSections] = useState<DocumentSection[]>([]);
  const [report, setReport] = useState<any>(null);
  const [summary, setSummary] = useState<any>(null);
  const [introduction, setIntroduction] = useState<any>(null);
  const [abbreviations, setAbbreviations] = useState<any[]>([]);
  const [tariffs, setTariffs] = useState<any[]>([]);
  const [bills, setBills] = useState<any[]>([]);
  const [billsAnalysis, setBillsAnalysis] = useState<string | null>(null);
  const [hvacAnalysis, setHvacAnalysis] = useState<string | null>(null);
  const [hvacAnalysisGenerating, setHvacAnalysisGenerating] = useState(false);
  const [electricityBalance, setElectricityBalance] = useState<Array<{ load_type: string; total_consumption_kwh: number; percentage: number }>>([]);
  const [electricityBalanceAnalysis, setElectricityBalanceAnalysis] = useState<string | null>(null);
  const [energyBalanceAnalysis, setEnergyBalanceAnalysis] = useState<string | null>(null);
  const [energyBalanceTableData, setEnergyBalanceTableData] = useState<Array<{
    sourceName: string;
    consumption: number;
    cost: number;
    energyKwh: number;
    percentage: number;
  }>>([]);
  const [generalRecommendations, setGeneralRecommendations] = useState<Array<{ text: string; order: number }>>([]);
  const [energySavingOpportunities, setEnergySavingOpportunities] = useState<Array<{
    description: string;
    implementation_cost: number;
    saving_kwh_per_year: number;
    saving_nis_per_year: number;
  }>>([]);
  const [deviceCategories, setDeviceCategories] = useState<Array<{ id: number; name: string; slug: string }>>([]);
  const [propertyDevices, setPropertyDevices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // New section form
  const [newSectionTitle, setNewSectionTitle] = useState("");

  // New subsection form
  const [newSubsectionSectionId, setNewSubsectionSectionId] = useState<number | null>(null);
  const [newSubsectionTitle, setNewSubsectionTitle] = useState("");
  const [newSubsectionType, setNewSubsectionType] = useState<SubsectionType>("text");
  const [newSubsectionContent, setNewSubsectionContent] = useState("");
  const [newSubsectionImages, setNewSubsectionImages] = useState<Array<{ file: File; caption?: string }>>([]);
  const [newSubsectionImagesText, setNewSubsectionImagesText] = useState(""); // Text content before images
  const [newSubsectionPdf, setNewSubsectionPdf] = useState<File | null>(null);
  const [showSubsectionTypeModal, setShowSubsectionTypeModal] = useState(false);
  const [pendingSectionId, setPendingSectionId] = useState<number | null>(null);
  const [modalScreen, setModalScreen] = useState<'select' | 'form'>('select');
  const [selectedTypeForForm, setSelectedTypeForForm] = useState<string | null>(null);
  const [editingSubsection, setEditingSubsection] = useState<DocumentSubsection | null>(null);
  const viewerRef = useRef<HTMLDivElement>(null);
  const billsChartRef = useRef<HTMLDivElement | null>(null);
  const electricityBalanceChartRef = useRef<HTMLDivElement | null>(null);
  const electricityBalanceSankeyRef = useRef<HTMLDivElement | null>(null);
  const energyBalanceChartRef = useRef<HTMLDivElement | null>(null);
  const deviceCategoryChartRefs = useRef<Map<number, HTMLDivElement | null>>(new Map());
  const deviceCategorySankeyRefs = useRef<Map<number, HTMLDivElement | null>>(new Map());
  const hvacEquationsRef = useRef<HTMLDivElement | null>(null);
  const drawerContentRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [categoryAnalysisModal, setCategoryAnalysisModal] = useState<{
    isOpen: boolean;
    subsection: DocumentSubsection | null;
    categoryId?: number;
    categoryName?: string;
  }>({ isOpen: false, subsection: null });
  const [categoryAnalysisForm, setCategoryAnalysisForm] = useState<{ intro: string; outro: string }>({
    intro: '',
    outro: '',
  });
  const [categoryAnalysisOriginal, setCategoryAnalysisOriginal] = useState<{ intro: string; outro: string }>({
    intro: '',
    outro: '',
  });
  const [categoryAnalysisLoading, setCategoryAnalysisLoading] = useState(false);
  const [categoryAnalysisSaving, setCategoryAnalysisSaving] = useState(false);
  const [categoryAnalysisError, setCategoryAnalysisError] = useState<string | null>(null);
  
  // Drawer state
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [chatMessage, setChatMessage] = useState("");
  const [chatMessages, setChatMessages] = useState<Array<{ role: 'user' | 'assistant'; content: string }>>([]);
  const [isLoadingChat, setIsLoadingChat] = useState(false);
  const [abortController, setAbortController] = useState<AbortController | null>(null);
  const [isAddToContextModalOpen, setIsAddToContextModalOpen] = useState(false);
  const [contextOptions, setContextOptions] = useState<{
    abbreviations: boolean;
    tariffs: boolean;
    summary: boolean;
    introduction: boolean;
    energyBills: boolean;
    deviceCategories: number[]; // Array of category IDs
  }>({
    abbreviations: false,
    tariffs: false,
    summary: false,
    introduction: false,
    energyBills: false,
    deviceCategories: []
  });

  const loadDeviceCategories = useCallback(async (propertyId: number) => {
    try {
      // NOTE: Backend API should include category_id in WHERE clause when retrieving device names
      // to prevent collisions when two devices in different categories have the same device_key
      const response = await api.get(`/property-devices?property_id=${propertyId}`);
      if (response.data && Array.isArray(response.data)) {
        const deviceData = response.data;
        const categoryMap = new Map<number, string>();
        deviceData.forEach((device: any) => {
          const categoryId = device.category_id;
          const categoryName =
            device.category?.lookup_value ||
            device.category?.name ||
            device.category_name;
          if (categoryId && categoryName) {
            categoryMap.set(Number(categoryId), categoryName);
          }
        });
        const categoriesArray = Array.from(categoryMap.entries()).map(([id, name]) => ({
          id,
          name,
          slug: `device_category_${id}`
        }));
        setDeviceCategories(categoriesArray);
        setPropertyDevices(deviceData);
      } else {
        setDeviceCategories([]);
        setPropertyDevices([]);
      }
    } catch (error) {
      console.error('Could not load device categories:', error);
      setDeviceCategories([]);
      setPropertyDevices([]);
    }
  }, []);

  // Auto-scroll viewer to bottom when sections change
  useEffect(() => {
    if (viewerRef.current) {
      viewerRef.current.scrollTop = viewerRef.current.scrollHeight;
    }
  }, [sections]);

  // Load conversation history when drawer opens and reportId is available
  useEffect(() => {
    const loadConversationHistory = async () => {
      if (isDrawerOpen && reportId) {
        try {
          const apiUrl = getApiUrl();
          const token = getAuthToken();
          
          const response = await fetch(`${apiUrl}/chat/conversation/${reportId}`, {
            headers: {
              'Authorization': token ? `Bearer ${token}` : '',
            },
          });

          if (response.ok) {
            const data = await response.json();
            if (data.messages && data.messages.length > 0) {
              setChatMessages(data.messages);
            } else {
              // Clear messages if no conversation exists for this report
              setChatMessages([]);
            }
          }
        } catch (error) {
          console.error('Error loading conversation history:', error);
        }
      } else if (!isDrawerOpen) {
        // Clear messages when drawer closes
        setChatMessages([]);
      }
    };

    loadConversationHistory();
  }, [isDrawerOpen, reportId]);

  const load = useCallback(async () => {
    if (!reportId) {
      setError("Report ID is required");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await fetchDocumentByReportId(reportId);
      setDoc(data);
      
      // Load sections with subsections
      const sectionsData = await listSections(data.id);
      setSections(sectionsData);
      
      // Load report data to get property_id, abbreviations, and tariffs
      let abbreviationsLoaded = false;
      let tariffsLoaded = false;
      let reportData = null;
      try {
        const reportResponse = await api.get(`/reports/${reportId}`);
        reportData = reportResponse.data;
        setReport(reportData);
        
        // Debug: Log cover_image value
        if (reportData.cover_image) {
          console.log('Cover image value:', reportData.cover_image);
        }
        
        // Check if report has abbreviations relationship loaded
        if (reportData && reportData.abbreviations && Array.isArray(reportData.abbreviations) && reportData.abbreviations.length > 0) {
          setAbbreviations(reportData.abbreviations);
          console.log('Abbreviations from report:', reportData.abbreviations);
          abbreviationsLoaded = true;
        }
        
        // Check if report has tariffs relationship loaded
        if (reportData && reportData.tariffs && Array.isArray(reportData.tariffs) && reportData.tariffs.length > 0) {
          setTariffs(reportData.tariffs);
          console.log('Tariffs from report:', reportData.tariffs);
          tariffsLoaded = true;
        }
      } catch (e) {
        // Report might not exist, that's okay
        console.warn('Could not load report data:', e);
      }

      // Load summary data for this report
      try {
        const summaryResponse = await api.get(`/report-summaries?report_id=${reportId}`);
        if (summaryResponse.data && summaryResponse.data.length > 0) {
          // Get the latest summary (assuming they're ordered by created_at desc)
          const latestSummary = summaryResponse.data[0];
          setSummary(latestSummary);
        }
      } catch (e) {
        // Summary might not exist, that's okay
        console.warn('Could not load summary data:', e);
      }

      // Load introduction data for this report
      try {
        const introductionResponse = await api.get(`/report-introductions/${reportId}`);
        if (introductionResponse.data) {
          setIntroduction(introductionResponse.data);
        }
      } catch (e) {
        // Introduction might not exist, that's okay
        console.warn('Could not load introduction data:', e);
      }

      // Load energy saving opportunities for the report's property (summary section table)
      if (reportData?.property_id) {
        try {
          const oppResponse = await api.get(`/properties/${reportData.property_id}/energy-saving-opportunities`);
          if (oppResponse.data?.opportunities && Array.isArray(oppResponse.data.opportunities)) {
            setEnergySavingOpportunities(oppResponse.data.opportunities);
          } else {
            setEnergySavingOpportunities([]);
          }
        } catch (e) {
          console.warn('Could not load energy saving opportunities:', e);
          setEnergySavingOpportunities([]);
        }
      }

      // Load abbreviations separately if not included in report response
      if (!abbreviationsLoaded) {
        try {
          // First get the abbreviation IDs for this report
          const abbreviationsIdsResponse = await api.get(`/report-abbreviations/${reportId}`);
          console.log('Abbreviations IDs response:', abbreviationsIdsResponse.data);
          
          if (abbreviationsIdsResponse.data && Array.isArray(abbreviationsIdsResponse.data) && abbreviationsIdsResponse.data.length > 0) {
            // Fetch full abbreviation data for each ID
            const abbreviationPromises = abbreviationsIdsResponse.data.map((id: number) => 
              api.get(`/abbreviations/${id}`).catch(() => null)
            );
            const abbreviationResponses = await Promise.all(abbreviationPromises);
            const abbreviationsData = abbreviationResponses
              .filter((response: any) => response && response.data)
              .map((response: any) => response.data);
            setAbbreviations(abbreviationsData);
            console.log('Abbreviations set from IDs:', abbreviationsData);
          } else {
            setAbbreviations([]);
          }
        } catch (e) {
          // Abbreviations might not exist, that's okay
          console.warn('Could not load abbreviations data:', e);
          setAbbreviations([]);
        }
      }

      // Load tariffs separately if not included in report response
      if (!tariffsLoaded) {
        try {
          const tariffsResponse = await api.get(`/tariffs?report_id=${reportId}`);
          console.log('Tariffs response:', tariffsResponse.data);
          
          if (tariffsResponse.data) {
            const tariffsData = Array.isArray(tariffsResponse.data) 
              ? tariffsResponse.data 
              : (tariffsResponse.data.data || []);
            setTariffs(tariffsData);
            console.log('Tariffs set:', tariffsData);
          } else {
            setTariffs([]);
          }
        } catch (e) {
          // Tariffs might not exist, that's okay
          console.warn('Could not load tariffs data:', e);
          setTariffs([]);
        }
      }

      // Load bills data using property_id from report
      if (reportData && reportData.property_id) {
        try {
          await loadDeviceCategories(reportData.property_id);
          const billsResponse = await api.get(`/ebills?property_id=${reportData.property_id}`);
          console.log('Bills response:', billsResponse.data);
          console.log('Property ID used:', reportData.property_id);
          
          if (billsResponse.data) {
            const billsData = Array.isArray(billsResponse.data) 
              ? billsResponse.data 
              : (billsResponse.data.data || []);
            console.log('Bills data extracted:', billsData);
            // Sort by date ascending (oldest first)
            const sortedBills = [...billsData].sort((a: any, b: any) => {
              // Compare dates as strings (YYYY-MM format)
              if (a.date && b.date) {
                if (a.date < b.date) return -1; // Older date comes first
                if (a.date > b.date) return 1;
              }
              return 0;
            });
            // Format dates to show full month name and year
            const formattedBills = sortedBills.map((bill: any) => {
              const numericValue = typeof bill.value === 'number' ? bill.value : parseFloat(bill.value ?? '0');
              const energyValue = typeof bill.energy_consumption_kwh === 'number' ? bill.energy_consumption_kwh : parseFloat(bill.energy_consumption_kwh ?? '0');

              if (bill.date) {
                const [year, month] = bill.date.split('-');
                const dateObj = new Date(parseInt(year), parseInt(month) - 1);
                const monthName = dateObj.toLocaleString('en-US', { month: 'long' });
                return {
                  ...bill,
                  value: Number.isFinite(numericValue) ? numericValue : 0,
                  energy_consumption_kwh: Number.isFinite(energyValue) ? energyValue : 0,
                  formattedDate: `${monthName} ${year}`
                };
              }

              return {
                ...bill,
                value: Number.isFinite(numericValue) ? numericValue : 0,
                energy_consumption_kwh: Number.isFinite(energyValue) ? energyValue : 0,
              };
            });
            console.log('Bills sorted:', formattedBills);
            setBills(formattedBills);
            console.log('Bills set:', sortedBills);
          } else {
            console.log('No bills data in response');
            setBills([]);
          }

          // Load bills analysis
          try {
            const analysisResponse = await api.get(`/bills-analysis/${reportData.property_id}`);
            if (analysisResponse.data && analysisResponse.data.analysis) {
              setBillsAnalysis(analysisResponse.data.analysis);
              console.log('Bills analysis loaded:', analysisResponse.data.analysis);
            } else {
              setBillsAnalysis(null);
            }
          } catch (e) {
            // Analysis might not exist, that's okay
            console.warn('Could not load bills analysis:', e);
            setBillsAnalysis(null);
          }

          // Load HVAC analysis (for HVAC section paragraph)
          try {
            const hvacResponse = await api.get(`/hvac-analysis/${reportData.property_id}`);
            if (hvacResponse.data && hvacResponse.data.analysis) {
              setHvacAnalysis(hvacResponse.data.analysis);
            } else {
              setHvacAnalysis(null);
            }
          } catch (e) {
            console.warn('Could not load HVAC analysis:', e);
            setHvacAnalysis(null);
          }

          // Load electricity balance
          try {
            const balanceResponse = await api.get(`/electricity-balance/${reportData.property_id}`);
            if (balanceResponse.data && balanceResponse.data.balance) {
              setElectricityBalance(balanceResponse.data.balance);
              console.log('Electricity balance loaded:', balanceResponse.data.balance);
            }
            if (balanceResponse.data && balanceResponse.data.analysis) {
              setElectricityBalanceAnalysis(balanceResponse.data.analysis);
              console.log('Electricity balance analysis loaded:', balanceResponse.data.analysis);
            }
          } catch (e) {
            // Electricity balance might not exist, that's okay
            console.warn('Could not load electricity balance:', e);
            setElectricityBalance([]);
            setElectricityBalanceAnalysis(null);
          }

          // Load energy balance data (for energy_balance subsection)
          try {
            const energyBalanceSourcesResponse = await api.get(`/energy-balance/${reportData.property_id}/sources`);
            const energyBalanceResponse = await api.get(`/energy-balance/${reportData.property_id}`);
            const energyBalanceAnalysisResponse = await api.get(`/energy-balance/${reportData.property_id}/analysis`);
            
            const sources = energyBalanceSourcesResponse.data.sources || [];
            const electricityFromBills = energyBalanceSourcesResponse.data.electricity_from_bills || null;
            const balance = energyBalanceResponse.data.balance || [];
            const analysis = energyBalanceAnalysisResponse.data.analysis || null;
            
            setEnergyBalanceAnalysis(analysis);
            
            // Build table data from balance and sources
            const tableData: Array<{
              sourceName: string;
              consumption: number;
              cost: number;
              energyKwh: number;
              percentage: number;
            }> = [];
            
            // Create a map of balance values by source_id
            const balanceMap: Record<number, { value: number | null; power_generated: number | null }> = {};
            balance.forEach((item: { source_id: number; value: number | null; power_generated: number | null }) => {
              balanceMap[item.source_id] = { value: item.value, power_generated: item.power_generated };
            });
            
            // First, collect all sources with data
            const sourcesWithData: Array<{
              source: { id: number; type: string; name: string; unit_cost: number; unit: string };
              consumption: number;
              cost: number;
              energyKwh: number;
            }> = [];
            
            sources.forEach((source: { id: number; type: string; name: string; unit_cost: number; unit: string }) => {
              const isElectricity = source.type === 'electricity';
              const consumption = isElectricity && electricityFromBills !== null
                ? electricityFromBills
                : (balanceMap[source.id]?.value || 0);
              
              const tariffUnitCost = source.unit_cost || 0;
              const cost = consumption > 0 && tariffUnitCost > 0 ? consumption * tariffUnitCost : 0;
              
              const energyKwh = isElectricity
                ? (electricityFromBills || 0)
                : (balanceMap[source.id]?.power_generated || 0);
              
              // Only include sources with data
              if (consumption > 0 || energyKwh > 0) {
                sourcesWithData.push({
                  source,
                  consumption,
                  cost,
                  energyKwh
                });
              }
            });
            
            // Calculate total power generated for percentage (only from sources with data)
            const totalPowerGenerated = sourcesWithData.reduce((sum, item) => {
              console.log("energy debug", "Total: ", item.energyKwh, sum);
              return sum + parseFloat(item.energyKwh.toString());
            }, 0);
            
            // Build table rows with percentages
            sourcesWithData.forEach((item) => {
              const percentage = totalPowerGenerated > 0 ? (item.energyKwh / totalPowerGenerated) * 100 : 0;
              console.log("energy debug",{
                sourceName: item.source.name,
                consumption: Math.round(item.consumption),
                cost: Math.round(item.cost),
                energyKwh: Math.round(item.energyKwh),
                percentage: Math.round(percentage)
              }, totalPowerGenerated)
              tableData.push({
                sourceName: item.source.name,
                consumption: Math.round(item.consumption),
                cost: Math.round(item.cost),
                energyKwh: Math.round(item.energyKwh),
                percentage: Math.round(percentage)
              });
            });
            
            // Add total row
            if (tableData.length > 0) {
              const totalCost = tableData.reduce((sum, row) => sum + row.cost, 0);
              const totalEnergy = tableData.reduce((sum, row) => sum + row.energyKwh, 0);
              tableData.push({
                sourceName: 'Total',
                consumption: 0, // No total for consumption
                cost: Math.round(totalCost),
                energyKwh: Math.round(totalEnergy),
                percentage: 100
              });
            }
            
            setEnergyBalanceTableData(tableData);
          } catch (e) {
            console.warn('Could not load energy balance data:', e);
            setEnergyBalanceAnalysis(null);
            setEnergyBalanceTableData([]);
          }

          // Load general recommendations (for general_recommendations subsection)
          try {
            const recommendationsResponse = await api.get(`/properties/${reportData.property_id}/general-recommendations`);
            if (recommendationsResponse.data && recommendationsResponse.data.recommendations && recommendationsResponse.data.selected_status) {
              const recommendations = recommendationsResponse.data.recommendations || [];
              const selectedStatus = recommendationsResponse.data.selected_status || [];
              const order = recommendationsResponse.data.order || [];
              
              // Filter to only selected recommendations and apply order
              const selectedRecommendations: Array<{ text: string; order: number }> = [];
              
              // Create ordered list of indices
              const orderedIndices = order.length === recommendations.length 
                ? order 
                : recommendations.map((_: any, i: number) => i);
              
              // Build array of selected recommendations with their order
              orderedIndices.forEach((originalIndex: number, displayOrder: number) => {
                if (selectedStatus[originalIndex] && recommendations[originalIndex]) {
                  selectedRecommendations.push({
                    text: recommendations[originalIndex],
                    order: displayOrder
                  });
                }
              });
              
              setGeneralRecommendations(selectedRecommendations);
              console.log('General recommendations loaded:', selectedRecommendations);
            } else {
              setGeneralRecommendations([]);
            }
          } catch (e) {
            // General recommendations might not exist, that's okay
            console.warn('Could not load general recommendations:', e);
            setGeneralRecommendations([]);
          }
        } catch (e) {
          // Bills might not exist, that's okay
          console.warn('Could not load bills data:', e);
          setBills([]);
          setBillsAnalysis(null);
          setElectricityBalance([]);
          setElectricityBalanceAnalysis(null);
        }
      } else {
        console.log('No property_id in report data:', reportData);
        setBills([]);
        setBillsAnalysis(null);
        setElectricityBalance([]);
        setElectricityBalanceAnalysis(null);
        setDeviceCategories([]);
      }
    } catch (e: any) {
      setError(e?.message ?? "Failed to load");
    } finally {
      setLoading(false);
    }
  }, [reportId, loadDeviceCategories]);

  useEffect(() => { if (reportId) load(); }, [reportId, load]);

  // Section management
  async function addNewSection() {
    if (!newSectionTitle.trim() || !doc) return;
    setSaving(true);
    try {
      await createSection(doc.id, { title: newSectionTitle, section_type: 'dynamic' });
      setNewSectionTitle("");
      await load();
      showNotification("Section added successfully", 'success');
    } catch (e: any) {
      showNotification(e?.message ?? "Failed to add section", 'error');
    } finally {
      setSaving(false);
    }
  }

  async function editSection(section: DocumentSection) {
    if (!doc) return;
    const title = prompt("Section title", section.title) ?? section.title;
    if (title === section.title) return;
    setSaving(true);
    try {
      await updateSection(doc.id, section.id, { title });
      await load();
      showNotification("Section updated successfully", 'success');
    } catch (e: any) {
      showNotification(e?.message ?? "Failed to update section", 'error');
    } finally {
      setSaving(false);
    }
  }

  async function removeSection(section: DocumentSection) {
    if (!doc) return;
    if (!window.confirm(`Delete section "${section.title}"? All subsections will also be deleted.`)) return;
    setSaving(true);
    try {
      await deleteSection(doc.id, section.id);
      // Update local state instead of reloading
      setSections(prevSections => prevSections.filter(s => s.id !== section.id));
      showNotification("Section deleted successfully", 'success');
    } catch (e: any) {
      showNotification(e?.message ?? "Failed to delete section", 'error');
    } finally {
      setSaving(false);
    }
  }

  async function moveSection(sectionId: number, direction: -1 | 1) {
    if (!doc) return;
    const currentIndex = sections.findIndex(s => s.id === sectionId);
    if (currentIndex === -1) return;
    const newIndex = currentIndex + direction;
    if (newIndex < 0 || newIndex >= sections.length) return;

    const newSections = [...sections];
    [newSections[currentIndex], newSections[newIndex]] = [newSections[newIndex], newSections[currentIndex]];
    setSections(newSections);

    setSaving(true);
    try {
      await setSectionOrder(doc.id, newSections.map(s => s.id));
      await load();
    } catch (e: any) {
      showNotification(e?.message ?? "Failed to reorder sections", 'error');
      await load(); // Reload on error
    } finally {
      setSaving(false);
    }
  }

  const loadImageAsDataUrl = async (imageUrl?: string | null): Promise<string | null> => {
    if (!imageUrl) {
      return null;
    }
    
    // If already a data URL, return it
    if (imageUrl.startsWith('data:')) {
      return imageUrl;
    }
    
    let resolvedUrl = imageUrl;
    
    // If not a full URL, construct it
    if (!/^https?:\/\//i.test(resolvedUrl) && !resolvedUrl.startsWith('data:')) {
      const baseUrl = getApiBaseUrl();
      // Remove any leading/trailing slashes from baseUrl
      const cleanBaseUrl = baseUrl.replace(/\/+$/, '');
      
      // If it already starts with /storage/, use it as-is (backend returns this format)
      if (resolvedUrl.startsWith('/storage/')) {
        resolvedUrl = `${cleanBaseUrl}${resolvedUrl}`;
      } else if (resolvedUrl.startsWith('storage/')) {
        // If it starts with storage/ (no leading slash), add leading slash
        resolvedUrl = `${cleanBaseUrl}/${resolvedUrl}`;
      } else {
        // If it doesn't start with storage/, add it
        const cleanPath = resolvedUrl.replace(/^\/+/, ''); // Remove leading slashes
        resolvedUrl = `${cleanBaseUrl}/storage/${cleanPath}`;
      }
    }
    
    console.log('Resolving image URL:', imageUrl, '->', resolvedUrl);
    
    try {
      console.log('Fetching image from:', resolvedUrl);
      // Get auth token for authenticated requests
      const token = localStorage.getItem('auth_token');
      const headers: HeadersInit = {};
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      
      const response = await fetch(resolvedUrl, { 
        mode: 'cors',
        credentials: 'include', // Include cookies for authenticated requests
        headers: headers
      });
      
      if (!response.ok) {
        console.error('Failed to fetch image:', resolvedUrl, 'Status:', response.status, response.statusText);
        const errorText = await response.text().catch(() => '');
        console.error('Response body:', errorText);
        throw new Error(`Failed to fetch image: ${response.status} ${response.statusText}`);
      }
      
      const blob = await response.blob();
      console.log('Image blob received:', blob.type, blob.size, 'bytes');
      
      if (!blob.type.startsWith('image/')) {
        console.warn('Fetched file is not an image:', blob.type);
      }
      
      return await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const result = reader.result as string;
          if (result && result.startsWith('data:image/')) {
            console.log('Image converted to data URL successfully, length:', result.length, 'Format:', result.substring(0, 30) + '...');
            resolve(result);
          } else {
            console.error('Invalid data URL format:', result ? result.substring(0, 50) : 'null');
            reject(new Error('Invalid data URL format'));
          }
        };
        reader.onerror = (e) => {
          console.error('FileReader error for image:', resolvedUrl, e);
          reject(new Error('Failed to read image data'));
        };
        reader.readAsDataURL(blob);
      });
    } catch (error) {
      console.error('Could not load image for PDF:', resolvedUrl, error);
      if (error instanceof Error) {
        console.error('Error details:', error.message, error.stack);
      }
      return null;
    }
  };

  const formatCurrency = (value: unknown): string => {
    const numericValue = typeof value === 'number' ? value : parseFloat(value as string);
    if (Number.isNaN(numericValue)) {
      return '';
    }
    return `₪ ${numericValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const formatEnergy = (value: unknown): string => {
    const numericValue = typeof value === 'number' ? value : parseFloat(value as string);
    if (Number.isNaN(numericValue)) {
      return '';
    }
    return numericValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const deviceCategoryTables = useMemo(() => {
    const tables: Record<number, { rows: DeviceGroupRow[]; grandTotal: number }> = {};
    const rowMaps: Record<number, Map<string, DeviceGroupRow>> = {};

    propertyDevices.forEach((device) => {
      const categoryId = Number(device.category_id);
      if (!Number.isFinite(categoryId)) {
        return;
      }

      if (!rowMaps[categoryId]) {
        rowMaps[categoryId] = new Map<string, DeviceGroupRow>();
        tables[categoryId] = { rows: [], grandTotal: 0 };
      }

      const deviceKey =
        device.device?.lookup_value ||
        device.device?.name ||
        device.device_key ||
        'Unspecified device';
      const categoryLabel =
        device.category?.lookup_value ||
        device.category?.name ||
        device.category_name ||
        '';
      const isCoolingRow = isCoolingRoomCategoryName(categoryLabel);
      const voltage =
        device.voltage != null && device.voltage !== ''
          ? Number(device.voltage)
          : null;
      const currentAmps =
        device.current_amps != null && device.current_amps !== ''
          ? Number(device.current_amps)
          : null;
      const powerFactor =
        device.power_factor != null && device.power_factor !== ''
          ? Number(device.power_factor)
          : null;
      let power = Number(device.power) || 0;
      if (
        isCoolingRow &&
        voltage != null &&
        currentAmps != null &&
        powerFactor != null &&
        voltage > 0 &&
        currentAmps > 0 &&
        powerFactor > 0
      ) {
        power = voltage * currentAmps * powerFactor;
      }
      const operationHours = Number(device.operation_hours) || 0;
      const quantity = Number(device.quantity) || 0;
      const totalConsumption =
        Number(device.total_consumption) ||
        (power * operationHours * (quantity || 1));

      // Include categoryId in groupKey to ensure devices with same key in different categories are treated separately
      // This prevents collisions when two devices in different categories have the same device_key
      const groupKey = isCoolingRow
        ? `${categoryId}|${deviceKey}|${voltage ?? ''}|${currentAmps ?? ''}|${powerFactor ?? ''}|${operationHours}`
        : `${categoryId}|${deviceKey}|${power}|${operationHours}`;
      const existing = rowMaps[categoryId]!.get(groupKey);

      if (existing) {
        existing.totalConsumption += totalConsumption;
        existing.quantity += quantity;
      } else {
        rowMaps[categoryId]!.set(groupKey, {
          deviceKey,
          power,
          operationHours,
          totalConsumption,
          quantity,
          voltage: isCoolingRow ? voltage : null,
          currentAmps: isCoolingRow ? currentAmps : null,
          powerFactor: isCoolingRow ? powerFactor : null,
        });
      }

      tables[categoryId]!.grandTotal += totalConsumption;
    });

    Object.entries(rowMaps).forEach(([catId, map]) => {
      tables[Number(catId)]!.rows = Array.from(map.values()).sort((a, b) => {
        if (a.deviceKey !== b.deviceKey) {
          return a.deviceKey.localeCompare(b.deviceKey);
        }
        if (a.power !== b.power) {
          return a.power - b.power;
        }
        return a.operationHours - b.operationHours;
      });
    });

    return tables;
  }, [propertyDevices]);

  /** HVAC devices grouped by capacity (ton) for consumption table. */
  const hvacConsumptionByCategoryId = useMemo(() => {
    type Acc = { qty: number; cons: number; opW: number; opQ: number };
    const bucketsByCat = new Map<number, Map<string, Acc>>();

    propertyDevices.forEach((device: any) => {
      const categoryLabel =
        device.category?.lookup_value ||
        device.category?.name ||
        device.category_name ||
        '';
      if (!isHvacCategoryLabel(categoryLabel)) return;
      const categoryId = Number(device.category_id);
      if (!Number.isFinite(categoryId)) return;

      const label = parseHvacCapacityTonLabel(device);
      if (!bucketsByCat.has(categoryId)) {
        bucketsByCat.set(categoryId, new Map());
      }
      const m = bucketsByCat.get(categoryId)!;
      const q = Number(device.quantity) || 0;
      const op = Number(device.operation_hours) || 0;
      const power = Number(device.power) || 0;
      const lineCons =
        Number(device.total_consumption) ||
        power * op * (q || 1);

      const acc: Acc = m.get(label) ?? { qty: 0, cons: 0, opW: 0, opQ: 0 };
      acc.qty += q;
      acc.cons += lineCons;
      const weight = q > 0 ? q : 1;
      acc.opW += op * weight;
      acc.opQ += weight;
      m.set(label, acc);
    });

    const out: Record<number, HvacConsumptionAggRow[]> = {};
    bucketsByCat.forEach((map, categoryId) => {
      const labels = Array.from(map.keys()).sort(compareHvacCapacityLabels);
      const totalCons = labels.reduce((s, lab) => s + (map.get(lab)?.cons ?? 0), 0);
      out[categoryId] = labels.map((capacityLabel) => {
        const acc = map.get(capacityLabel)!;
        const operationHours = acc.opQ > 0 ? acc.opW / acc.opQ : 0;
        return {
          capacityLabel,
          quantity: acc.qty,
          operationHours,
          consumptionKwh: acc.cons,
          percentage: totalCons > 0 ? (acc.cons / totalCons) * 100 : 0,
        };
      });
    });
    return out;
  }, [propertyDevices]);

  // Device category map for all device categories
  const deviceCategoryMap = useMemo(() => {
    const map = new Map<string, { id: number; name: string }>();
    deviceCategories.forEach((category) => {
      if (category.slug && category.slug.startsWith('device_category_')) {
        map.set(category.slug, { id: category.id, name: category.name });
      }
    });
    return map;
  }, [deviceCategories]);

  const formatNumber = useCallback(
    (value: number, fractionDigits = 2) =>
      value.toLocaleString(undefined, {
        minimumFractionDigits: fractionDigits,
        maximumFractionDigits: fractionDigits,
      }),
    []
  );

  const getHvacDetailsFromStorage = useCallback(
    (categoryId: number) => {
      try {
        if (!report?.property_id) return null;
        const key = `hvac_details_${report.property_id}_${categoryId}`;
        const raw = localStorage.getItem(key);
        if (!raw) return null;
        return JSON.parse(raw) as { totalConditionedSpaceM2?: string; notes?: string };
      } catch (e) {
        console.warn('Failed to read HVAC details from storage:', e);
        return null;
      }
    },
    [report?.property_id]
  );

  const renderDeviceCategoryTable = useCallback(
    ({
      categoryId,
      categoryName,
      subsection,
      showAnalysisText = true,
      onOpenAnalysisModal,
    }: RenderDeviceCategoryParams) => {
      const tableData = deviceCategoryTables[categoryId];
      
      // HVAC: intro/outro + optional AI paragraph only (no device tables). Cooling room uses device tables with V/I/PF.
      const isHvac = categoryName && (
        categoryName.toLowerCase().includes('hvac') ||
        categoryName.toLowerCase().includes('havac')
      );

      if (isHvac) {
        const handleGenerateHvacAnalysis = async () => {
          if (!report?.property_id) return;
          setHvacAnalysisGenerating(true);
          try {
            const r = await api.post('/hvac-analysis/analyze', { property_id: report.property_id });
            const analysis = r.data?.analysis;
            if (analysis) {
              await api.post('/hvac-analysis/store', { property_id: report.property_id, analysis });
              setHvacAnalysis(analysis);
              showNotification('HVAC paragraph generated and saved.', 'success');
            } else {
              showNotification('Failed to generate HVAC analysis.', 'error');
            }
          } catch (e: any) {
            showNotification(e?.response?.data?.error || 'Failed to generate HVAC analysis', 'error');
          } finally {
            setHvacAnalysisGenerating(false);
          }
        };

        return (
          <>
            {showAnalysisText && subsection?.analysis_intro && (
              <div
                style={{
                  marginBottom: '16px',
                  fontSize: '14px',
                  lineHeight: '1.6',
                  color: '#333333',
                  whiteSpace: 'pre-line',
                }}
              >
                {subsection.analysis_intro}
              </div>
            )}
            {(() => {
              const hvacRows = hvacConsumptionByCategoryId[categoryId] ?? [];
              const hvacTotal = hvacRows.reduce((s, r) => s + r.consumptionKwh, 0);
              if (hvacRows.length === 0) {
                return (
                  <div
                    style={{
                      marginBottom: '16px',
                      padding: '12px',
                      border: '1px solid #ccc',
                      borderRadius: '4px',
                      color: '#666666',
                      fontSize: '14px',
                    }}
                  >
                    {
                      'No HVAC device data with identifiable capacity to summarize. Add devices under this category (e.g. capacity in description or device name such as "1.5 ton").'
                    }
                  </div>
                );
              }
              return (
                <>
                  <div
                    style={{
                      marginBottom: '12px',
                      fontSize: '14px',
                      fontWeight: 'bold',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '12px',
                    }}
                  >
                    <span>HVAC Consumption</span>
                    {onOpenAnalysisModal && (
                      <button
                        type="button"
                        onClick={onOpenAnalysisModal}
                        style={{
                          padding: '6px 14px',
                          backgroundColor: '#228B22',
                          color: '#ffffff',
                          border: 'none',
                          borderRadius: '4px',
                          cursor: 'pointer',
                          fontSize: '13px',
                        }}
                      >
                        Analysis
                      </button>
                    )}
                  </div>
                  <table
                    style={{
                      width: '100%',
                      borderCollapse: 'collapse',
                      border: '1px solid #000000',
                      color: '#000000',
                      marginBottom: '16px',
                    }}
                  >
                    <thead>
                      <tr>
                        <th
                          style={{
                            backgroundColor: '#228B22',
                            color: '#ffffff',
                            padding: '8px 12px',
                            border: '1px solid #000000',
                            textAlign: 'left',
                          }}
                        >
                          Air conditioner capacity (ton)
                        </th>
                        <th
                          style={{
                            backgroundColor: '#228B22',
                            color: '#ffffff',
                            padding: '8px 12px',
                            border: '1px solid #000000',
                            textAlign: 'right',
                          }}
                        >
                          Quantity
                        </th>
                        <th
                          style={{
                            backgroundColor: '#228B22',
                            color: '#ffffff',
                            padding: '8px 12px',
                            border: '1px solid #000000',
                            textAlign: 'right',
                          }}
                        >
                          operation time(h/Year)
                        </th>
                        <th
                          style={{
                            backgroundColor: '#228B22',
                            color: '#ffffff',
                            padding: '8px 12px',
                            border: '1px solid #000000',
                            textAlign: 'right',
                          }}
                        >
                          consumption (kWh/Year)
                        </th>
                        <th
                          style={{
                            backgroundColor: '#228B22',
                            color: '#ffffff',
                            padding: '8px 12px',
                            border: '1px solid #000000',
                            textAlign: 'right',
                          }}
                        >
                          Percentage (%)
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {hvacRows.map((r, i) => (
                        <tr key={`${r.capacityLabel}-${i}`}>
                          <td style={{ padding: '8px 12px', border: '1px solid #000000' }}>
                            {formatHvacCapacityDisplay(r.capacityLabel)}
                          </td>
                          <td style={{ padding: '8px 12px', border: '1px solid #000000', textAlign: 'right' }}>
                            {formatNumber(r.quantity, 0)}
                          </td>
                          <td style={{ padding: '8px 12px', border: '1px solid #000000', textAlign: 'right' }}>
                            {formatNumber(r.operationHours, 0)}
                          </td>
                          {i === 0 ? (
                            <td
                              rowSpan={hvacRows.length + 1}
                              style={{
                                padding: '8px 12px',
                                border: '1px solid #000000',
                                textAlign: 'right',
                                verticalAlign: 'middle',
                              }}
                            >
                              {formatNumber(hvacTotal, 2)}
                            </td>
                          ) : null}
                          <td style={{ padding: '8px 12px', border: '1px solid #000000', textAlign: 'right' }}>
                            {formatNumber(r.percentage, 0)}
                          </td>
                        </tr>
                      ))}
                      <tr>
                        <td
                          colSpan={3}
                          style={{
                            padding: '8px 12px',
                            border: '1px solid #000000',
                            fontWeight: 'bold',
                          }}
                        >
                          Total
                        </td>
                        <td
                          style={{
                            padding: '8px 12px',
                            border: '1px solid #000000',
                            fontWeight: 'bold',
                            textAlign: 'right',
                          }}
                        >
                          {formatNumber(100, 0)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </>
              );
            })()}
            {/* AI-generated HVAC paragraph (HVAC section only) */}
            {isHvac && (
              <div
                style={{
                  marginBottom: '16px',
                  fontSize: '14px',
                  lineHeight: '1.6',
                  color: '#333333',
                }}
              >
                {hvacAnalysis ? (
                  <div style={{ whiteSpace: 'pre-line' }}>{hvacAnalysis}</div>
                ) : (
                  <div style={{ color: '#666', fontStyle: 'italic', marginBottom: '8px' }}>
                    No HVAC paragraph yet. Generate one using the button below.
                  </div>
                )}
                <button
                  type="button"
                  onClick={handleGenerateHvacAnalysis}
                  disabled={hvacAnalysisGenerating}
                  style={{
                    marginTop: '8px',
                    padding: '8px 16px',
                    backgroundColor: hvacAnalysisGenerating ? '#ccc' : '#228B22',
                    color: 'white',
                    border: 'none',
                    borderRadius: '4px',
                    cursor: hvacAnalysisGenerating ? 'not-allowed' : 'pointer',
                    fontSize: '14px',
                  }}
                >
                  {hvacAnalysisGenerating ? 'Generating…' : (hvacAnalysis ? 'Regenerate with AI' : 'Generate with AI')}
                </button>
              </div>
            )}
            {showAnalysisText && subsection?.analysis_outro && (
              <div
                style={{
                  marginTop: '16px',
                  fontSize: '14px',
                  lineHeight: '1.6',
                  color: '#333333',
                  whiteSpace: 'pre-line',
                }}
              >
                {subsection.analysis_outro}
              </div>
            )}
          </>
        );
      }

      const isCoolingRoom = isCoolingRoomCategoryName(categoryName);
      
      if (!tableData || tableData.rows.length === 0) {
        return (
          <div style={{ padding: '12px', border: '1px solid #ccc', borderRadius: '4px', color: '#333333' }}>
            No device data available for this category.
          </div>
        );
      }

      return (
        <>
          {showAnalysisText && subsection?.analysis_intro && (
            <div
              style={{
                marginBottom: '16px',
                fontSize: '14px',
                lineHeight: '1.6',
                color: '#333333',
                whiteSpace: 'pre-line',
              }}
            >
              {subsection.analysis_intro}
            </div>
          )}
          {!isCoolingRoom && (
            <>
              <div
                style={{
                  marginBottom: '12px',
                  fontSize: '14px',
                  fontWeight: 'bold',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px',
                }}
              >
                <span>
                  {categoryName && categoryName.length > 0
                    ? `${categoryName} Consumption`
                    : 'Lighting Consumption'}
                </span>
                {onOpenAnalysisModal && (
                  <button
                    onClick={onOpenAnalysisModal}
                    style={{
                      padding: '6px 14px',
                      backgroundColor: '#228B22',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '4px',
                      cursor: 'pointer',
                      fontSize: '13px',
                    }}
                  >
                    Analysis
                  </button>
                )}
              </div>
              <table style={{ width: '100%', borderCollapse: 'collapse', border: '1px solid #000000', color: '#000000' }}>
                <thead>
                  <tr>
                    <th style={{ backgroundColor: '#228B22', color: '#ffffff', padding: '8px 12px', border: '1px solid #000000', textAlign: 'left' }}>Device type</th>
                    <th style={{ backgroundColor: '#228B22', color: '#ffffff', padding: '8px 12px', border: '1px solid #000000', textAlign: 'right' }}>Watt</th>
                    <th style={{ backgroundColor: '#228B22', color: '#ffffff', padding: '8px 12px', border: '1px solid #000000', textAlign: 'right' }}>Operation Time(h/Year)</th>
                    <th style={{ backgroundColor: '#228B22', color: '#ffffff', padding: '8px 12px', border: '1px solid #000000', textAlign: 'right' }}>Total number</th>
                    <th style={{ backgroundColor: '#228B22', color: '#ffffff', padding: '8px 12px', border: '1px solid #000000', textAlign: 'right' }}>Consumption (kWh)</th>
                  </tr>
                </thead>
                <tbody>
                  {tableData.rows.map((row, idx) => (
                    <tr key={`${row.deviceKey}-${idx}`}>
                      <td style={{ padding: '8px 12px', border: '1px solid #000000' }}>{row.deviceKey}</td>
                      <td style={{ padding: '8px 12px', border: '1px solid #000000', textAlign: 'right' }}>{formatNumber(row.power, 0)}</td>
                      <td style={{ padding: '8px 12px', border: '1px solid #000000', textAlign: 'right' }}>{formatNumber(row.operationHours)}</td>
                      <td style={{ padding: '8px 12px', border: '1px solid #000000', textAlign: 'right' }}>{formatNumber(row.quantity, 0)}</td>
                      <td style={{ padding: '8px 12px', border: '1px solid #000000', textAlign: 'right' }}>{formatNumber(row.totalConsumption)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={4} style={{ padding: '8px 12px', border: '1px solid #000000', fontWeight: 'bold', textAlign: 'right' }}>
                      Grand Total
                    </td>
                    <td style={{ padding: '8px 12px', border: '1px solid #000000', fontWeight: 'bold', textAlign: 'right' }}>
                      {formatNumber(tableData.grandTotal)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </>
          )}
          {isCoolingRoom && onOpenAnalysisModal && (
            <div
              style={{
                marginBottom: '12px',
                display: 'flex',
                justifyContent: 'flex-end',
              }}
            >
              <button
                onClick={onOpenAnalysisModal}
                style={{
                  padding: '6px 14px',
                  backgroundColor: '#228B22',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontSize: '13px',
                }}
              >
                Analysis
              </button>
            </div>
          )}
          {isCoolingRoom &&
            (() => {
              const eq = getCoolingRoomEquationSample(tableData.rows);
              if (!eq) {
                return (
                  <div style={{ marginTop: '12px', fontSize: '13px', lineHeight: '1.6', color: '#333333' }}>
                    Power (W) is calculated as <strong>V × I × PF</strong> (voltage × current × power factor). Enter voltage, current, and power factor on a device row to show the worked power and energy calculations below.
                  </div>
                );
              }
              return (
                <div
                  style={{
                    marginTop: '24px',
                    fontSize: '14px',
                    lineHeight: '1.8',
                    color: '#333333',
                    fontFamily: 'inherit',
                  }}
                >
                  <div style={{ marginBottom: '16px' }}>
                    <div style={{ fontWeight: 'bold', marginBottom: '4px' }}>Power (p) calculation:</div>
                    <div>p = V × I × PF</div>
                    <div>
                      = {formatEquationNumber(eq.v, 2)} × {formatEquationNumber(eq.i, 2)} ×{' '}
                      {formatEquationNumber(eq.pf, 3)}
                    </div>
                    <div>= {formatEquationNumber(eq.powerKw, 2)} kW</div>
                  </div>
                  <div>
                    <div style={{ fontWeight: 'bold', marginBottom: '4px' }}>Energy (E) calculation:</div>
                    <div>E = P × Operating Hour</div>
                    <div>
                      = {formatEquationNumber(eq.powerKw, 2)} × {formatEquationNumber(eq.opHours, 0)}
                    </div>
                    <div>= {formatEquationNumber(eq.energyKwh, 0)} kWh</div>
                  </div>
                </div>
              );
            })()}
          {(() => {
            if (isCoolingRoom) {
              return null;
            }
            const summaryMap = new Map<string, number>();
            tableData.rows.forEach((row) => {
              summaryMap.set(
                row.deviceKey,
                (summaryMap.get(row.deviceKey) || 0) + row.totalConsumption
              );
            });
            const summaryRows = Array.from(summaryMap.entries()).map(([deviceKey, totalConsumption]) => ({
              deviceKey,
              totalConsumption,
              percentage: tableData.grandTotal > 0 ? (totalConsumption / tableData.grandTotal) * 100 : 0,
            })).sort((a, b) => b.totalConsumption - a.totalConsumption);

            if (summaryRows.length === 0) {
              return null;
            }

            const isElectricalAppliances = Boolean(
              categoryName && categoryName.toLowerCase().includes('electrical appliances')
            );

            return (
              <>
                {!isElectricalAppliances && (
                  <>
                    <div style={{ marginTop: '24px', marginBottom: '12px', fontSize: '14px', fontWeight: 'bold' }}>
                      Total {categoryName || 'Lighting'} Consumption
                    </div>
                    <table style={{ width: '100%', borderCollapse: 'collapse', border: '1px solid #000000', color: '#000000' }}>
                      <thead>
                        <tr>
                          <th style={{ backgroundColor: '#228B22', color: '#ffffff', padding: '8px 12px', border: '1px solid #000000', textAlign: 'left' }}>Device type</th>
                          <th style={{ backgroundColor: '#228B22', color: '#ffffff', padding: '8px 12px', border: '1px solid #000000', textAlign: 'right' }}>Consumption (kWh)</th>
                          <th style={{ backgroundColor: '#228B22', color: '#ffffff', padding: '8px 12px', border: '1px solid #000000', textAlign: 'right' }}>Percentage (%)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {summaryRows.map((row, idx) => (
                          <tr key={`${row.deviceKey}-${idx}`}>
                            <td style={{ padding: '8px 12px', border: '1px solid #000000' }}>{row.deviceKey}</td>
                            <td style={{ padding: '8px 12px', border: '1px solid #000000', textAlign: 'right' }}>{formatNumber(row.totalConsumption)}</td>
                            <td style={{ padding: '8px 12px', border: '1px solid #000000', textAlign: 'right' }}>{formatNumber(row.percentage)}</td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr>
                          <td style={{ padding: '8px 12px', border: '1px solid #000000', fontWeight: 'bold', textAlign: 'right' }}>
                            Grand Total
                          </td>
                          <td style={{ padding: '8px 12px', border: '1px solid #000000', fontWeight: 'bold', textAlign: 'right' }}>
                            {formatNumber(tableData.grandTotal)}
                          </td>
                          <td style={{ padding: '8px 12px', border: '1px solid #000000', fontWeight: 'bold', textAlign: 'right' }}>
                            100.00
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </>
                )}
                {(() => {
                  // Cooling room: no chart (section already shows only intro/outro, no table)
                  if (isElectricalAppliances) {
                    // Render Sankey chart for electrical appliances
                    const formatPercentage = (value: number) => {
                      if (value === null || typeof value === 'undefined' || Number.isNaN(value)) {
                        return '0%';
                      }
                      const rounded = Math.round(value * 100) / 100;
                      return `${rounded}%`;
                    };

                    // Create nodes: source (Total) + targets (each device type)
                    const nodes = [
                      { label: `Total ${categoryName} Consumption (100%)` },
                      ...summaryRows.map(row => ({ 
                        label: `${row.deviceKey} (${formatPercentage(row.percentage)})` 
                      }))
                    ];

                    // Create links: from source (index 0) to each target
                    const links = summaryRows.map((row, index) => ({
                      source: 0,
                      target: index + 1,
                      value: row.percentage,
                      label: `${row.deviceKey}: ${formatPercentage(row.percentage)}`
                    }));

                    const sankeyData: any = {
                      type: 'sankey',
                      node: {
                        pad: 15,
                        thickness: 20,
                        line: {
                          color: 'black',
                          width: 0.5
                        },
                        label: nodes.map(n => n.label),
                        color: ['#228B22', ...summaryRows.map((_, i) => {
                          const colors = ['#32CD32', '#90EE90', '#98FB98', '#ADFF2F', '#7CFC00', '#228B22'];
                          return colors[i % colors.length];
                        })]
                      },
                      link: {
                        source: links.map(l => l.source),
                        target: links.map(l => l.target),
                        value: links.map(l => l.value),
                        label: links.map(l => l.label),
                        color: links.map(() => 'rgba(34, 139, 34, 0.4)')
                      }
                    };

                    return (
                      <div style={{ marginTop: '32px', marginBottom: '10px' }}>
                        <div 
                          ref={(el) => {
                            if (el && categoryId) {
                              deviceCategorySankeyRefs.current.set(categoryId, el);
                            }
                          }}
                          style={{ width: '100%', height: '400px' }}
                        >
                          <Plot
                            data={[sankeyData]}
                            layout={{
                              font: { size: 12 },
                              height: 400,
                              margin: { l: 0, r: 0, t: 0, b: 0 }
                            }}
                            config={{ displayModeBar: false }}
                            style={{ width: '100%', height: '100%' }}
                          />
                        </div>
                        <div style={{ textAlign: 'center', marginTop: '4px', marginBottom: '0px', fontSize: '14px', fontWeight: 'bold' }}>
                          {categoryName} Consumption
                        </div>
                      </div>
                    );
                  } else {
                    // Render Pie chart for other categories (like lighting)
                    return (
                      <div style={{ marginTop: '32px', marginBottom: '10px' }}>
                        <div 
                          ref={(el) => {
                            if (el && categoryId) {
                              deviceCategoryChartRefs.current.set(categoryId, el);
                            }
                          }}
                          style={{ width: '100%', height: '300px' }}
                        >
                          <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                              <Pie
                                data={summaryRows}
                                dataKey="percentage"
                                nameKey="deviceKey"
                                cx="50%"
                                cy="50%"
                                outerRadius={120}
                                label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                              >
                                {summaryRows.map((entry, index) => {
                                  const colors = ['#228B22', '#32CD32', '#90EE90', '#98FB98', '#ADFF2F', '#7CFC00'];
                                  return <Cell key={`lighting-cell-${index}`} fill={colors[index % colors.length]} />;
                                })}
                              </Pie>
                            </PieChart>
                          </ResponsiveContainer>
                        </div>
                        <div style={{ textAlign: 'center', marginTop: '4px', marginBottom: '0px', fontSize: '14px', fontWeight: 'bold' }}>
                          {categoryName || 'Lighting'} Consumption
                        </div>
                      </div>
                    );
                  }
                })()}
              </>
            );
          })()}
          {showAnalysisText && subsection?.analysis_outro && (
            <div
              style={{
                marginTop: '16px',
                fontSize: '14px',
                lineHeight: '1.6',
                color: '#333333',
                whiteSpace: 'pre-line',
              }}
            >
              {subsection.analysis_outro}
            </div>
          )}
        </>
      );
    },
    [
      deviceCategoryTables,
      formatNumber,
      getHvacDetailsFromStorage,
      hvacAnalysis,
      hvacAnalysisGenerating,
      hvacConsumptionByCategoryId,
      report,
      showNotification,
    ]
  );

  const categoryAnalysisHasChanges = useMemo(
    () =>
      categoryAnalysisForm.intro !== categoryAnalysisOriginal.intro ||
      categoryAnalysisForm.outro !== categoryAnalysisOriginal.outro,
    [categoryAnalysisForm, categoryAnalysisOriginal]
  );

  const openCategoryAnalysisModal = useCallback(
    (subsection: DocumentSubsection, categoryId: number, categoryName?: string) => {
      const intro = subsection.analysis_intro ?? '';
      const outro = subsection.analysis_outro ?? '';
      setCategoryAnalysisModal({ isOpen: true, subsection, categoryId, categoryName });
      setCategoryAnalysisForm({ intro, outro });
      setCategoryAnalysisOriginal({ intro, outro });
      setCategoryAnalysisError(null);
    },
    []
  );

  // Strategy manager for rendering subsections
  const subsectionStrategyManager = useMemo(() => {
    const propertyId = report?.property_id;
    return SubsectionStrategyManager.createDefault(
      deviceCategoryMap,
      deviceCategoryTables,
      renderDeviceCategoryTable,
      doc ? openCategoryAnalysisModal : undefined,
      propertyId
    );
  }, [deviceCategoryMap, deviceCategoryTables, renderDeviceCategoryTable, doc, openCategoryAnalysisModal, report]);

  const closeCategoryAnalysisModal = useCallback(() => {
    setCategoryAnalysisModal({ isOpen: false, subsection: null });
    setCategoryAnalysisError(null);
    setCategoryAnalysisLoading(false);
    setCategoryAnalysisSaving(false);
  }, []);

  const handleCategoryAnalysisChange = useCallback((field: 'intro' | 'outro', value: string) => {
    setCategoryAnalysisForm((prev) => ({ ...prev, [field]: value }));
  }, []);

  const resetCategoryAnalysisForm = useCallback(() => {
    setCategoryAnalysisForm(categoryAnalysisOriginal);
    setCategoryAnalysisError(null);
  }, [categoryAnalysisOriginal]);

  const refreshCategoryAnalysis = useCallback(async () => {
    if (!doc?.id || !categoryAnalysisModal.subsection) {
      return;
    }
    setCategoryAnalysisLoading(true);
    setCategoryAnalysisError(null);
    try {
      const response = await analyzeDeviceCategoryAnalysis(doc.id, categoryAnalysisModal.subsection.id);
      setCategoryAnalysisForm({
        intro: response.analysis.intro,
        outro: response.analysis.outro,
      });
    } catch (error: any) {
      const message = error?.response?.data?.error ?? error?.message ?? 'Failed to generate analysis.';
      setCategoryAnalysisError(message);
      showNotification(message, 'error');
    } finally {
      setCategoryAnalysisLoading(false);
    }
  }, [doc?.id, categoryAnalysisModal.subsection, showNotification]);

  const saveCategoryAnalysis = useCallback(async () => {
    if (!doc?.id || !categoryAnalysisModal.subsection) {
      return;
    }
    setCategoryAnalysisSaving(true);
    setCategoryAnalysisError(null);
    try {
      const response = await storeDeviceCategoryAnalysis(doc.id, categoryAnalysisModal.subsection.id, {
        analysis_intro: categoryAnalysisForm.intro,
        analysis_outro: categoryAnalysisForm.outro,
      });
      const updatedSubsection = response.subsection;

      setSections((prevSections) =>
        prevSections.map((section) => ({
          ...section,
          subsections: section.subsections?.map((ss) =>
            ss.id === updatedSubsection.id ? { ...ss, ...updatedSubsection } : ss
          ) ?? section.subsections,
        }))
      );
      setCategoryAnalysisModal((prev) =>
        prev.isOpen ? { ...prev, subsection: updatedSubsection } : prev
      );
      const intro = updatedSubsection.analysis_intro ?? '';
      const outro = updatedSubsection.analysis_outro ?? '';
      setCategoryAnalysisOriginal({ intro, outro });
      setCategoryAnalysisForm({ intro, outro });
      showNotification('Analysis saved successfully', 'success');
    } catch (error: any) {
      const message = error?.response?.data?.error ?? error?.message ?? 'Failed to save analysis.';
      setCategoryAnalysisError(message);
      showNotification(message, 'error');
    } finally {
      setCategoryAnalysisSaving(false);
    }
  }, [doc?.id, categoryAnalysisModal.subsection, categoryAnalysisForm, setSections, showNotification]);

  // Recursively remove font references from content to avoid "Unknown font format" errors
  const removeFontReferences = (content: any): any => {
    if (content === null || content === undefined) {
      return content;
    }
    
    if (Array.isArray(content)) {
      return content.map(item => removeFontReferences(item));
    }
    
    if (typeof content === 'object') {
      const cleaned: any = {};
      for (const key in content) {
        // Remove all font-related properties
        if (key === 'font' || key === 'fontFamily' || key === 'fonts') {
          // Skip font properties completely
          continue;
        }
        // Recursively clean nested objects
        cleaned[key] = removeFontReferences(content[key]);
      }
      return cleaned;
    }
    
    return content;
  };

  const pushHtmlContent = (contentArray: Content[], html?: string | null) => {
    if (!html) return;
    
    // Configure defaultStyles for htmlToPdfmake (no font references)
    const defaultStylesConfig: any = {
        p: { margin: [0, 6, 0, 6] },
      strong: { fontSize: 12 },
      b: { fontSize: 12 },
      em: { fontSize: 11 },
      i: { fontSize: 11 }
    };
    
    // Parse HTML to pdfmake content
    const parsed = htmlToPdfmake(html, {
      defaultStyles: defaultStylesConfig
    });
    
    // Only remove font references if Roboto is not configured
    // htmlToPdfmake might add font: 'Roboto' even if it's not available
    const cleaned = hasRobotoFonts() ? parsed : removeFontReferences(parsed);
    
    if (cleaned && Array.isArray(cleaned) && cleaned.length > 0) {
      contentArray.push({ stack: cleaned, margin: [0, 0, 0, 10] });
    }
  };

  const buildAbbreviationsTable = (): ContentTable => ({
    table: {
      headerRows: 1,
      widths: ['auto', '*'],
      body: [
        [
          { text: 'Abbreviation', style: 'tableHeader' },
          { text: 'Meaning', style: 'tableHeader' }
        ],
        ...abbreviations.map((abbr) => [
          { text: abbr.abbreviation || abbr.abbr || abbr.abbreviation_text || '', style: 'tableCell' },
          { text: abbr.meaning || abbr.definition || abbr.meaning_text || '', style: 'tableCell' }
        ])
      ]
    },
    layout: 'lightHorizontalLines',
    margin: [0, 0, 0, 12]
  });

  const buildTariffsTable = (): ContentTable => ({
    table: {
      headerRows: 1,
      widths: ['*', 'auto', 'auto'],
      body: [
        [
          { text: 'Source', style: 'tableHeader' },
          { text: 'Unit', style: 'tableHeader' },
          { text: 'Unit Cost', style: 'tableHeader' }
        ],
        ...tariffs.map((tariff) => [
          { text: tariff.source?.name || tariff.source_name || 'N/A', style: 'tableCell' },
          { text: tariff.source?.unit || tariff.unit || '', style: 'tableCell' },
          { text: formatCurrency(tariff.unit_cost), style: 'tableCell' }
        ])
      ]
    },
    layout: 'lightHorizontalLines',
    margin: [0, 0, 0, 12]
  });

  const buildEnergySavingOpportunitiesTable = (): ContentTable => {
    const totalCost = energySavingOpportunities.reduce((s, r) => s + (Number(r.implementation_cost) || 0), 0);
    const totalKwh = energySavingOpportunities.reduce((s, r) => s + (Number(r.saving_kwh_per_year) || 0), 0);
    const totalNis = energySavingOpportunities.reduce((s, r) => s + (Number(r.saving_nis_per_year) || 0), 0);
    const dataRows = energySavingOpportunities.map((row, index) => {
      const spbp = row.saving_nis_per_year > 0
        ? (row.implementation_cost / row.saving_nis_per_year)
        : (row.implementation_cost === 0 ? 0 : null);
      return [
        { text: String(index + 1), style: 'tableCell', alignment: 'center' as const },
        { text: row.description || '', style: 'tableCell' },
        { text: String(Number(row.implementation_cost).toLocaleString()), style: 'tableCell', alignment: 'right' as const },
        { text: String(Number(row.saving_kwh_per_year).toLocaleString()), style: 'tableCell', alignment: 'right' as const },
        { text: String(Number(row.saving_nis_per_year).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })), style: 'tableCell', alignment: 'right' as const },
        { text: spbp !== null ? String(spbp.toFixed(2)) : '—', style: 'tableCell', alignment: 'right' as const }
      ];
    });
    const totalRow = [
      { text: '', style: 'tableCell' },
      { text: 'Total', style: 'tableCell', bold: true },
      { text: String(totalCost.toLocaleString()), style: 'tableCell', alignment: 'right' as const, bold: true },
      { text: String(totalKwh.toLocaleString()), style: 'tableCell', alignment: 'right' as const, bold: true },
      { text: String(totalNis.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })), style: 'tableCell', alignment: 'right' as const, bold: true },
      { text: '', style: 'tableCell' }
    ];
    return {
      table: {
        headerRows: 1,
        widths: [24, '*', 'auto', 'auto', 'auto', 'auto'],
        body: [
          [
            { text: 'No.', style: 'tableHeader', alignment: 'center' as const },
            { text: 'Energy saving opportunities', style: 'tableHeader' },
            { text: 'Implementation cost(NIS)', style: 'tableHeader', alignment: 'right' as const },
            { text: 'kWh/Year', style: 'tableHeader', alignment: 'right' as const },
            { text: 'NIS/Year', style: 'tableHeader', alignment: 'right' as const },
            { text: 'SPBP(year)', style: 'tableHeader', alignment: 'right' as const }
          ],
          ...dataRows,
          totalRow
        ]
      },
      layout: 'lightHorizontalLines',
      margin: [0, 12, 0, 12]
    } as unknown as ContentTable;
  };

  const buildBillsTable = (): ContentTable => {
    // Calculate totals
    const totalEnergy = bills.reduce((sum, bill) => {
      const energy = typeof bill.energy_consumption_kwh === 'number' 
        ? bill.energy_consumption_kwh 
        : parseFloat(bill.energy_consumption_kwh ?? '0');
      return sum + (Number.isFinite(energy) ? energy : 0);
    }, 0);
    
    const totalCost = bills.reduce((sum, bill) => {
      const cost = typeof bill.value === 'number' ? bill.value : parseFloat(bill.value ?? '0');
      return sum + (Number.isFinite(cost) ? cost : 0);
    }, 0);

    return {
      table: {
        headerRows: 1,
        widths: ['*', 'auto', 'auto'],
        body: [
          [
            { text: 'Month', style: 'tableHeader' },
            { text: 'Energy Consumption (kWh)', style: 'tableHeader' },
            { text: 'Energy cost (NIS)', style: 'tableHeader' }
          ],
          ...bills.map((bill) => [
            { text: bill.formattedDate || bill.date || 'N/A', style: 'tableCell' },
            { text: formatEnergy(bill.energy_consumption_kwh), style: 'tableCell' },
            { text: formatCurrency(bill.value), style: 'tableCell' }
          ]),
          [
            { text: 'Total', style: 'tableCell', fontSize: 11 }, // Increased fontSize instead of bold
            { text: formatEnergy(totalEnergy), style: 'tableCell', fontSize: 11 }, // Increased fontSize instead of bold
            { text: formatCurrency(totalCost), style: 'tableCell', fontSize: 11 } // Increased fontSize instead of bold
          ]
        ]
      },
      layout: 'lightHorizontalLines',
      margin: [0, 0, 0, 12]
    };
  };

  const buildElectricityBalanceTable = (): ContentTable => {
    const balanceRows = electricityBalance.filter(row => row.load_type !== 'Total');
    const totalRow = electricityBalance.find(row => row.load_type === 'Total');

    return {
      table: {
        headerRows: 1,
        widths: ['*', 'auto', 'auto'],
        body: [
          [
            { text: 'Load Type', style: 'tableHeader' },
            { text: 'Total Consumption (kWh)', style: 'tableHeader' },
            { text: 'Percentage (%)', style: 'tableHeader' }
          ],
          ...balanceRows.map((row) => [
            { text: row.load_type, style: 'tableCell' },
            { text: row.total_consumption_kwh.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }), style: 'tableCell' },
            { text: `${row.percentage}%`, style: 'tableCell' }
          ]),
          ...(totalRow ? [[
            { text: totalRow.load_type, style: 'tableCell', fontSize: 11 },
            { text: totalRow.total_consumption_kwh.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }), style: 'tableCell', fontSize: 11 },
            { text: `${totalRow.percentage}%`, style: 'tableCell', fontSize: 11 }
          ]] : [])
        ]
      },
      layout: 'lightHorizontalLines',
      margin: [0, 0, 0, 12]
    };
  };

  const buildDeviceCategoryTable = (categoryId: number): ContentTable | null => {
    const tableData = deviceCategoryTables[categoryId];
    if (!tableData || tableData.rows.length === 0) {
      return null;
    }

    const categoryMeta = deviceCategories.find((c) => c.id === categoryId);
    if (isCoolingRoomCategoryName(categoryMeta?.name)) {
      return null;
    }

    return {
      table: {
        headerRows: 1,
        widths: ['*', 'auto', 'auto', 'auto', 'auto'],
        body: [
          [
            { text: 'Device type', style: 'tableHeader' },
            { text: 'Watt', style: 'tableHeader' },
            { text: 'Operation Time(h/Year)', style: 'tableHeader' },
            { text: 'Total number', style: 'tableHeader' },
            { text: 'Consumption (kWh)', style: 'tableHeader' }
          ],
          ...tableData.rows.map((row) => [
            { text: row.deviceKey, style: 'tableCell' },
            { text: formatNumber(row.power, 0), style: 'tableCell' },
            { text: formatNumber(row.operationHours), style: 'tableCell' },
            { text: formatNumber(row.quantity, 0), style: 'tableCell' },
            { text: formatNumber(row.totalConsumption), style: 'tableCell' }
          ]),
          [
            { text: 'Grand Total', colSpan: 4, style: 'tableCell', fontSize: 11 },
            {},
            {},
            {},
            { text: formatNumber(tableData.grandTotal), style: 'tableCell', fontSize: 11 }
          ]
        ]
      },
      layout: 'lightHorizontalLines',
      margin: [0, 0, 0, 12]
    };
  };

  const buildDeviceCategorySummaryTable = (categoryId: number): ContentTable | null => {
    const tableData = deviceCategoryTables[categoryId];
    if (!tableData || tableData.rows.length === 0) {
      return null;
    }

    const categoryMeta = deviceCategories.find((c) => c.id === categoryId);
    const metaName = categoryMeta?.name ?? '';
    if (metaName.toLowerCase().includes('electrical appliances')) {
      return null;
    }
    if (isCoolingRoomCategoryName(metaName)) {
      return null;
    }

    const summaryMap = new Map<string, number>();
    tableData.rows.forEach((row) => {
      summaryMap.set(
        row.deviceKey,
        (summaryMap.get(row.deviceKey) || 0) + row.totalConsumption
      );
    });
    const summaryRows = Array.from(summaryMap.entries()).map(([deviceKey, totalConsumption]) => ({
      deviceKey,
      totalConsumption,
      percentage: tableData.grandTotal > 0 ? (totalConsumption / tableData.grandTotal) * 100 : 0,
    })).sort((a, b) => b.totalConsumption - a.totalConsumption);

    if (summaryRows.length === 0) {
      return null;
    }

    return {
      table: {
        headerRows: 1,
        widths: ['*', 'auto', 'auto'],
        body: [
          [
            { text: 'Device type', style: 'tableHeader' },
            { text: 'Consumption (kWh)', style: 'tableHeader' },
            { text: 'Percentage (%)', style: 'tableHeader' }
          ],
          ...summaryRows.map((row) => [
            { text: row.deviceKey, style: 'tableCell' },
            { text: formatNumber(row.totalConsumption), style: 'tableCell' },
            { text: formatNumber(row.percentage), style: 'tableCell' }
          ]),
          [
            { text: 'Grand Total', style: 'tableCell', fontSize: 11 },
            { text: formatNumber(tableData.grandTotal), style: 'tableCell', fontSize: 11 },
            { text: '100.00', style: 'tableCell', fontSize: 11 }
          ]
        ]
      },
      layout: 'lightHorizontalLines',
      margin: [0, 0, 0, 12]
    };
  };

  const buildHvacConsumptionPdfTable = (rows: HvacConsumptionAggRow[]): ContentTable | null => {
    if (!rows.length) return null;
    const totalCons = rows.reduce((s, r) => s + r.consumptionKwh, 0);
    const spanRows = rows.length + 1;
    const body = [
      [
        { text: 'Air conditioner capacity (ton)', style: 'tableHeader' },
        { text: 'Quantity', style: 'tableHeader' },
        { text: 'operation time(h/Year)', style: 'tableHeader' },
        { text: 'consumption (kWh/Year)', style: 'tableHeader' },
        { text: 'Percentage (%)', style: 'tableHeader' },
      ],
      ...rows.map((r, i) => [
        { text: formatHvacCapacityDisplay(r.capacityLabel), style: 'tableCell' },
        { text: formatNumber(r.quantity, 0), style: 'tableCell', alignment: 'right' as const },
        { text: formatNumber(r.operationHours, 0), style: 'tableCell', alignment: 'right' as const },
        i === 0
          ? {
              text: formatNumber(totalCons, 2),
              style: 'tableCell',
              alignment: 'right' as const,
              rowSpan: spanRows,
            }
          : {},
        { text: formatNumber(r.percentage, 0), style: 'tableCell', alignment: 'right' as const },
      ]),
      [
        { text: 'Total', colSpan: 3, style: 'tableCell', bold: true },
        {},
        {},
        {},
        { text: formatNumber(100, 0), style: 'tableCell', alignment: 'right' as const, bold: true },
      ],
    ] as unknown as ContentTable['table']['body'];
    return {
      table: {
        headerRows: 1,
        widths: ['*', 'auto', 'auto', 'auto', 'auto'],
        body,
      },
      layout: 'lightHorizontalLines',
      margin: [0, 0, 0, 12],
    };
  };

  // Helper function to generate humanized period text from bills
  const getBillsPeriodText = (billsData: any[]): string => {
    if (!billsData || billsData.length === 0) {
      return 'period';
    }
    
    // Get all dates and sort them
    const dates = billsData
      .map(bill => bill.date)
      .filter(date => date)
      .sort();
    
    if (dates.length === 0) {
      return 'period';
    }
    
    const firstDate = dates[0];
    const lastDate = dates[dates.length - 1];
    
    try {
      // Parse dates (format: YYYY-MM or YYYY-MM-DD)
      const parseDate = (dateStr: string): { year: number; month: number } => {
        const parts = dateStr.split('-');
        const year = parseInt(parts[0], 10);
        const month = parseInt(parts[1], 10);
        return { year, month };
      };
      
      const first = parseDate(firstDate);
      const last = parseDate(lastDate);
      
      // Calculate total months
      const totalMonths = (last.year - first.year) * 12 + (last.month - first.month) + 1;
      
      // Generate humanized text
      if (totalMonths === 1) {
        return '1 month';
      } else if (totalMonths < 12) {
        return `${totalMonths} months`;
      } else if (totalMonths === 12) {
        return '12 months';
      } else {
        const years = Math.floor(totalMonths / 12);
        const remainingMonths = totalMonths % 12;
        if (remainingMonths === 0) {
          return years === 1 ? '1 year' : `${years} years`;
        } else {
          const yearText = years === 1 ? '1 year' : `${years} years`;
          const monthText = remainingMonths === 1 ? '1 month' : `${remainingMonths} months`;
          return `${yearText} and ${monthText}`;
        }
      }
    } catch (error) {
      console.error('Error calculating period from bills:', error);
      return 'period';
    }
  };

  const billsChartData = useMemo(() => {
    return bills.map((bill) => {
      const monthLabel = bill.formattedDate || bill.date || 'N/A';
      const cost = typeof bill.value === 'number' ? bill.value : parseFloat(bill.value ?? '0');
      const consumption = typeof bill.energy_consumption_kwh === 'number'
        ? bill.energy_consumption_kwh
        : parseFloat(bill.energy_consumption_kwh ?? '0');

      return {
        month: monthLabel,
        cost: Number.isFinite(cost) ? cost : 0,
        energyConsumption: Number.isFinite(consumption) ? consumption : 0,
      };
    });
  }, [bills]);

  const handlePrintPDF = async () => {
    try {
      showNotification('Generating PDF...', 'info');

      // Fetch latest report data to ensure we have the full cover_image URL
      let currentReport = report;
      if (reportId) {
        try {
          const reportResponse = await api.get(`/reports/${reportId}`);
          currentReport = reportResponse.data;
          console.log('Fetched latest report data for PDF:', {
            hasReport: !!currentReport,
            cover_image: currentReport?.cover_image,
            cover_image_type: typeof currentReport?.cover_image
          });
        } catch (error) {
          console.warn('Failed to fetch latest report data, using cached report:', error);
        }
      }

      const content: Content[] = [];
      const imageDataCache = new Map<string, string>();
      let billsChartDataUrl: string | null = null;
      let electricityBalanceChartDataUrl: string | null = null;
      // Track figures (charts and images) for Table of Figures
      let figureCounter = 0;
      const figures: Array<{figureNumber: number, caption: string, sectionNumber: number, subsectionNumber: number, page: number, type: 'chart' | 'image'}> = [];
      // Track tables for Table of Tables
      let tableCounter = 0;
      const tables: Array<{tableNumber: number, description: string, sectionNumber: number, subsectionNumber: number, page: number}> = [];
      let headerImageData: string | null = null;

      const resolveImageData = async (imagePath?: string | null): Promise<string | null> => {
        if (!imagePath) return null;
        if (imageDataCache.has(imagePath)) {
          return imageDataCache.get(imagePath) ?? null;
        }
        const dataUrl = await loadImageAsDataUrl(imagePath);
        if (dataUrl) {
          imageDataCache.set(imagePath, dataUrl);
        }
        return dataUrl ?? null;
      };

      if (billsChartRef.current && bills.length > 0) {
        try {
          const canvas = await html2canvas(billsChartRef.current, {
            backgroundColor: '#ffffff',
            scale: window.devicePixelRatio > 1 ? window.devicePixelRatio : 2,
            useCORS: true,
            logging: false
          });
          billsChartDataUrl = canvas.toDataURL('image/png');
        } catch (chartError) {
          console.warn('Failed to capture bills chart for PDF:', chartError);
        }
      }

      if (electricityBalanceChartRef.current && electricityBalance.length > 0) {
        try {
          const canvas = await html2canvas(electricityBalanceChartRef.current, {
            backgroundColor: '#ffffff',
            scale: window.devicePixelRatio > 1 ? window.devicePixelRatio : 2,
            useCORS: true,
            logging: false
          });
          electricityBalanceChartDataUrl = canvas.toDataURL('image/png');
        } catch (chartError) {
          console.warn('Failed to capture electricity balance chart for PDF:', chartError);
        }
      }

      let electricityBalanceSankeyDataUrl: string | null = null;
      if (electricityBalanceSankeyRef.current && electricityBalance.length > 0) {
        try {
          const canvas = await html2canvas(electricityBalanceSankeyRef.current, {
            backgroundColor: '#ffffff',
            scale: window.devicePixelRatio > 1 ? window.devicePixelRatio : 2,
            useCORS: true,
            logging: false
          });
          electricityBalanceSankeyDataUrl = canvas.toDataURL('image/png');
        } catch (chartError) {
          console.warn('Failed to capture electricity balance Sankey chart for PDF:', chartError);
        }
      }

      let energyBalanceChartDataUrl: string | null = null;
      if (energyBalanceChartRef.current && energyBalanceTableData.length > 0) {
        try {
          const canvas = await html2canvas(energyBalanceChartRef.current, {
            backgroundColor: '#ffffff',
            scale: window.devicePixelRatio > 1 ? window.devicePixelRatio : 2,
            useCORS: true,
            logging: false
          });
          energyBalanceChartDataUrl = canvas.toDataURL('image/png');
        } catch (chartError) {
          console.warn('Failed to capture energy balance chart for PDF:', chartError);
        }
      }

      // Capture device category pie charts
      const deviceCategoryChartDataUrls = new Map<number, string>();
      // Capture charts in parallel
      const chartCapturePromises = Array.from(deviceCategoryChartRefs.current.entries()).map(async ([categoryId, chartRef]) => {
        if (chartRef && deviceCategoryTables[categoryId]?.rows.length > 0) {
          try {
            const canvas = await html2canvas(chartRef, {
              backgroundColor: '#ffffff',
              scale: window.devicePixelRatio > 1 ? window.devicePixelRatio : 2,
              useCORS: true,
              logging: false
            });
            return { categoryId, dataUrl: canvas.toDataURL('image/png') };
          } catch (chartError) {
            console.warn(`Failed to capture device category chart for category ${categoryId}:`, chartError);
            return null;
          }
        }
        return null;
      });
      
      const chartResults = await Promise.all(chartCapturePromises);
      chartResults.forEach(result => {
        if (result) {
          deviceCategoryChartDataUrls.set(result.categoryId, result.dataUrl);
        }
      });

      // Capture EUI/ECI equations (rendered in Understanding Electricity Bills section)
      // Wait for KaTeX to finish rendering before capturing
      let hvacEquationsDataUrl: string | null = null;
      if (hvacEquationsRef.current) {
        try {
          const element = hvacEquationsRef.current;
          console.log('Capturing EUI/ECI equations, element:', element);
          
          // Wait for KaTeX to finish rendering (KaTeX renders asynchronously)
          await new Promise(resolve => setTimeout(resolve, 1000));
          
          // Check if KaTeX has rendered by looking for KaTeX elements
          const katexElements = element.querySelectorAll('.katex, .katex-display');
          console.log('KaTeX elements found:', katexElements.length);
          if (katexElements.length === 0) {
            // KaTeX hasn't rendered yet, wait more
            await new Promise(resolve => setTimeout(resolve, 500));
          }
          
          const canvas = await html2canvas(element, {
            backgroundColor: '#ffffff',
            scale: window.devicePixelRatio > 1 ? window.devicePixelRatio : 2,
            useCORS: true,
            logging: false,
            allowTaint: false
          });
          hvacEquationsDataUrl = canvas.toDataURL('image/png');
          console.log('EUI/ECI equations captured successfully, data URL length:', hvacEquationsDataUrl.length);
        } catch (equationsError) {
          console.warn('Failed to capture EUI/ECI equations for PDF:', equationsError);
        }
      } else {
        console.warn('hvacEquationsRef.current is null - EUI/ECI equations may not be rendered (e.g. bills subsection not in view)');
      }

      // Capture device category Sankey charts
      const deviceCategorySankeyDataUrls = new Map<number, string>();
      // Capture Sankey charts in parallel
      const sankeyCapturePromises = Array.from(deviceCategorySankeyRefs.current.entries()).map(async ([categoryId, chartRef]) => {
        if (chartRef && deviceCategoryTables[categoryId]?.rows.length > 0) {
          try {
            const canvas = await html2canvas(chartRef, {
              backgroundColor: '#ffffff',
              scale: window.devicePixelRatio > 1 ? window.devicePixelRatio : 2,
              useCORS: true,
              logging: false
            });
            return { categoryId, dataUrl: canvas.toDataURL('image/png') };
          } catch (chartError) {
            console.warn(`Failed to capture device category Sankey chart for category ${categoryId}:`, chartError);
            return null;
          }
        }
        return null;
      });
      
      const sankeyResults = await Promise.all(sankeyCapturePromises);
      sankeyResults.forEach(result => {
        if (result) {
          deviceCategorySankeyDataUrls.set(result.categoryId, result.dataUrl);
        }
      });

      // Cover page
      if (currentReport) {
        const coverStack: Content[] = [];
        // Load cover image as base64
        console.log('Report data for cover page:', {
          hasReport: !!currentReport,
          cover_image: currentReport.cover_image,
          cover_image_type: typeof currentReport.cover_image
        });
        
        if (currentReport.cover_image) {
          console.log('Loading cover image for PDF:', currentReport.cover_image);
          try {
            // Try to get image from DOM first if it's already loaded
            let coverImageData: string | null = null;
            const viewerImg = viewerRef.current?.querySelector('img[alt="Report Logo"]') as HTMLImageElement;
            if (viewerImg && viewerImg.complete && viewerImg.naturalWidth > 0) {
              try {
                // Try to get base64 from the loaded image
                const canvas = document.createElement('canvas');
                canvas.width = viewerImg.naturalWidth;
                canvas.height = viewerImg.naturalHeight;
                const ctx = canvas.getContext('2d');
                if (ctx) {
                  ctx.drawImage(viewerImg, 0, 0);
                  coverImageData = canvas.toDataURL('image/png');
                  console.log('Cover image extracted from DOM, size:', coverImageData.length);
                }
              } catch (domError) {
                console.warn('Failed to extract image from DOM, will fetch from URL:', domError);
              }
            }
            
            // If not found in DOM, fetch from URL
            if (!coverImageData) {
              coverImageData = await loadImageAsDataUrl(currentReport.cover_image);
            }
            
            console.log('Cover image data result:', {
              hasData: !!coverImageData,
              dataType: typeof coverImageData,
              dataLength: coverImageData?.length,
              dataPreview: coverImageData ? coverImageData.substring(0, 50) + '...' : 'null'
            });
            
            if (coverImageData) {
              headerImageData = coverImageData;
              console.log('Cover image loaded successfully, will be used as header');
              // Cover image is used as header (positioned absolutely at top)
              // Do not add it again to coverStack to avoid duplication
              // The header will appear on all pages including the cover page
            } else {
              console.warn('Cover image data is null after loading');
            }
          } catch (error) {
            console.error('Failed to load cover image for PDF:', error);
            if (error instanceof Error) {
              console.error('Error details:', error.message, error.stack);
            }
            // Continue without image if loading fails
          }
        } else {
          console.log('No cover image found in report');
        }
        coverStack.push({
          text: currentReport.report_title || doc?.title || 'Energy Audit Report',
          style: 'coverTitle',
          alignment: 'center',
          margin: [0, 0, 0, 20]
        });
        if (currentReport.property?.property_name) {
          coverStack.push({
            text: `Property: ${currentReport.property.property_name}`,
            style: 'coverSubtitle',
            alignment: 'center',
            margin: [0, 0, 0, 10]
          });
        }
        if (currentReport.auditor_name) {
          coverStack.push({
            text: `Auditor: ${currentReport.auditor_name}`,
            style: 'coverSubtitle',
            alignment: 'center',
            margin: [0, 0, 0, 10]
          });
        }
        coverStack.push({
          text: `Date: ${currentReport.created_at ? new Date(currentReport.created_at).toLocaleDateString() : new Date().toLocaleDateString()}`,
          style: 'coverSubtitle',
          alignment: 'center',
          margin: [0, 0, 0, 10]
        });

        // Cover page margin adjusted to account for header (header takes ~30-40 points with margins)
        // Top margin reduced since header is now shown on cover page
        content.push({ stack: coverStack, margin: [0, 20, 0, 0], pageBreak: 'after' });
      }

      // Table of Contents - calculate page numbers for each section and subsection
      // Check if there will be figures (charts or images) - needed for TOC page calculations
      const willHaveFigures = (billsChartDataUrl && bills.length > 0) ||
        (electricityBalanceChartDataUrl && electricityBalance.length > 0) ||
        (electricityBalanceSankeyDataUrl && electricityBalance.length > 0) ||
        (energyBalanceChartDataUrl && energyBalanceTableData.length > 0) || 
        sections?.some(section => 
          section.subsections?.some(subsection => 
            (subsection.subsection_type === 'images' && subsection.images && 
            (Array.isArray(subsection.images) ? subsection.images.length > 0 : true)) ||
            (subsection.slug && subsection.slug.startsWith('device_category_') && 
             deviceCategoryTables[parseInt(subsection.slug.replace('device_category_', ''), 10)]?.rows.length > 0)
          )
        ) || false;
      // Pre-scan to check if there will be tables
      const willHaveTables = sections?.some(section => 
        section.subsections?.some(subsection => 
          (subsection.slug === 'abbreviations' && abbreviations.length > 0) ||
          (subsection.slug === 'tariffs' && tariffs.length > 0) ||
          (subsection.slug === 'bills' && bills.length > 0) ||
          (subsection.slug && subsection.slug.startsWith('device_category_') && 
           deviceCategoryTables[parseInt(subsection.slug.replace('device_category_', ''), 10)]?.rows.length > 0)
        )
      ) || false;
      
      let tocEndIndex = -1; // Track TOC end position for inserting Table of Figures later
      if (report && sections && sections.length > 0) {
        const tocBody: any[] = [];
        
        // Calculate page numbers: track total pages used before each section
        // Table of Figures (if exists) is on page 1 (relative, after cover and TOC)
        // Table of Tables (if exists) is on page 2 (relative, after cover, TOC, and Table of Figures)
        // First section starts after Table of Figures and Table of Tables (if they exist)
        // Each section starts on a new page
        // Each subsection after the first gets its own page (pageBreak: 'before')
        const tableOfFiguresOffset = willHaveFigures ? 1 : 0; // Add 1 page if Table of Figures exists
        const tableOfTablesOffset = willHaveTables ? 1 : 0; // Add 1 page if Table of Tables exists
        const totalOffset = tableOfFiguresOffset + tableOfTablesOffset;
        let totalPagesBefore = 0;
        
        sections.forEach((section, sectionIndex) => {
          // Skip first section (index 0) - section numbering starts from second section as 1
          if (sectionIndex === 0) {
            // First section: don't add to TOC, but still count pages
            if (section.subsections && section.subsections.length > 0) {
              totalPagesBefore += section.subsections.length;
            } else {
              totalPagesBefore += 1;
            }
            return; // Skip first section
          }
          
          const sectionNumber = sectionIndex; // Second section (index 1) becomes section 1
          // First section starts after Table of Figures and Table of Tables (if they exist)
          // Subsequent sections start on new pages
          // Each section uses pages equal to its number of subsections
          const sectionStartPage = (totalPagesBefore + 1 + totalOffset);
          
          // Add section row
          tocBody.push([
            { 
              text: `${sectionNumber}. ${section.title}`, 
              style: 'tocSection',
              margin: [0, 4, 0, 4]
            },
            {
              text: `${sectionStartPage}`,
              style: 'tocPage',
              alignment: 'right',
              margin: [0, 4, 0, 4]
            }
          ]);
          
          // Add subsections
          if (section.subsections && section.subsections.length > 0) {
            section.subsections.forEach((subsection, subsectionIndex) => {
              // First section subsections: no numbering in TOC, just title
              // Other sections: sectionNumber.subsectionIndex
              const subsectionNumber = `${sectionNumber}.${subsectionIndex + 1}`;
              const subsectionTitle = subsection.title || (sectionIndex === 0 ? 'Subsection' : `Subsection ${subsectionNumber}`);
              
              // First subsection of first section is on same page as section header
              // All other subsections each get their own page (pageBreak: 'before')
              let subsectionStartPage: number;
              if (sectionIndex === 0 && subsectionIndex === 0) {
                // First subsection of first section shares page with section header
                subsectionStartPage = sectionStartPage;
              } else {
                // All other subsections: calculate based on total subsections before
                // First subsection of a section shares page with section header
                // Subsequent subsections each get their own page
                if (subsectionIndex === 0) {
                  // First subsection of section shares page with section header
                  subsectionStartPage = sectionStartPage;
                } else {
                  // Subsequent subsections: section page + subsection index
                  subsectionStartPage = sectionStartPage + subsectionIndex;
                }
              }
              
              tocBody.push([
                { 
                  text: sectionIndex === 0 ? subsectionTitle : `${subsectionNumber}. ${subsectionTitle}`, 
                  style: 'tocSubsection',
                  margin: [20, 2, 0, 2]
                },
                {
                  text: `${subsectionStartPage}`,
                  style: 'tocPage',
                  alignment: 'right',
                  margin: [0, 2, 0, 2]
                }
              ]);
            });
            
            // Update total: each subsection gets a page (first one shares with section header)
            // So a section with N subsections uses N pages
            totalPagesBefore += section.subsections.length;
          } else {
            // Section with no subsections still takes one page
            totalPagesBefore += 1;
          }
        });

        // Add "Table of Figures" entry to TOC only if figures will exist
        // Table of Figures is on page 3 (cover=1, TOC=2, Table of Figures=3)
        // But in TOC we show relative page numbers (excluding cover and TOC), so it's page 1
        let tableOfTablesPage = 1;
        if (willHaveFigures) {
          tocBody.push([
            { 
              text: 'Table of Figures', 
              style: 'tocSection',
              margin: [0, 4, 0, 4]
            },
            {
              text: '1',
              style: 'tocPage',
              alignment: 'right',
              margin: [0, 4, 0, 4]
            }
          ]);
          tableOfTablesPage = 2; // Table of Tables comes after Table of Figures
        }
        
        // Add "Table of Tables" entry to TOC only if tables will exist
        if (willHaveTables) {
          tocBody.push([
            { 
              text: 'Table of Tables', 
              style: 'tocSection',
              margin: [0, 4, 0, 4]
            },
            {
              text: `${tableOfTablesPage}`,
              style: 'tocPage',
              alignment: 'right',
              margin: [0, 4, 0, 4]
            }
          ]);
        }

        const tocTable: ContentTable = {
          table: {
            headerRows: 0,
            widths: ['*', 'auto'],
            body: tocBody
          },
          layout: 'noBorders',
          margin: [0, 20, 0, 0]
        };

        content.push({
          text: 'Table of Contents',
          style: 'sectionHeader',
          alignment: 'center',
          margin: [0, 40, 0, 30]
        });
        content.push(tocTable);
        content.push({ text: '', pageBreak: 'after' });
        
        // Track TOC end position for inserting Table of Figures later
        tocEndIndex = content.length;
      }

      const hasSections = sections && sections.length > 0;

      // Helper function to calculate subsection page number (same logic as TOC)
      // Accounts for Table of Figures offset if it exists
      const calculateSubsectionPage = (sectionIndex: number, subsectionIndex: number, sections: any[]): number => {
        const tableOfFiguresOffset = willHaveFigures ? 1 : 0; // Add 1 page if Table of Figures exists
        const tableOfTablesOffset = willHaveTables ? 1 : 0; // Add 1 page if Table of Tables exists
        const totalOffset = tableOfFiguresOffset + tableOfTablesOffset;
        let totalPagesBefore = 0;
        for (let i = 0; i < sectionIndex; i++) {
          if (sections[i].subsections && sections[i].subsections.length > 0) {
            totalPagesBefore += sections[i].subsections.length;
          } else {
            totalPagesBefore += 1;
          }
        }
        const sectionStartPage = sectionIndex === 0 ? (1 + totalOffset) : (totalPagesBefore + 1 + totalOffset);
        
        if (sectionIndex === 0 && subsectionIndex === 0) {
          return sectionStartPage;
        } else {
          if (subsectionIndex === 0) {
            return sectionStartPage;
          } else {
            return sectionStartPage + subsectionIndex;
          }
        }
      };

      if (hasSections) {
        for (let sectionIndex = 0; sectionIndex < sections.length; sectionIndex++) {
          const section = sections[sectionIndex];
          
          // Skip first section (index 0) in numbering - section numbering starts from second section as 1
          // But still render first section content without section number
          const sectionNumber = sectionIndex === 0 ? null : sectionIndex; // Second section (index 1) becomes section 1
          const isFirstSection = sectionIndex === 0;

          // Add page break before each section (except the first one)
          if (!isFirstSection) {
            content.push({ text: '', pageBreak: 'before' });
          }

          // Only show section header if not first section
          if (!isFirstSection) {
            content.push({
              text: `${sectionNumber}. ${section.title}`,
              style: 'sectionHeader',
              margin: [0, 20, 0, 8]
            });
          }

          if (section.subsections && section.subsections.length > 0) {
            for (let subsectionIndex = 0; subsectionIndex < section.subsections.length; subsectionIndex++) {
              const subsection = section.subsections[subsectionIndex];
              // First section subsections: no numbering, just title
              // Other sections: sectionNumber.1, sectionNumber.2...
              const subsectionTitle = isFirstSection
                ? (subsection.title || '')
                : (subsection.title
                    ? `${sectionNumber}.${subsectionIndex + 1}. ${subsection.title}`
                    : `${sectionNumber}.${subsectionIndex + 1}.`);

              const isFirstSubsectionInSection = subsectionIndex === 0;

              // Add page break before subsections, but not for the first subsection of a section
              // (since sections already start on new pages, and first subsection is on same page as section header)
              if (!isFirstSubsectionInSection) {
                content.push({ text: '', pageBreak: 'before' });
              }

              // Section title is only shown once at the beginning of each section (line 1826-1830)
              // Do not repeat it for each subsection

              content.push({
                text: subsectionTitle,
                style: 'subsectionHeader',
                margin: [0, 12, 0, 6]
              });

              if (subsection.slug === 'summary' && summary) {
                pushHtmlContent(content, summary.content_html || summary.content);
                if (energySavingOpportunities.length > 0) {
                  content.push({
                    text: 'Energy saving opportunities',
                    style: 'subsectionHeader',
                    margin: [0, 16, 0, 6],
                    fontSize: 14
                  });
                  content.push(buildEnergySavingOpportunitiesTable());
                }
              } else if (subsection.slug === 'introduction' && introduction) {
                pushHtmlContent(content, introduction.content_html || introduction.content);
              } else if (subsection.slug === 'abbreviations' && abbreviations.length > 0) {
                tableCounter++;
                const tableDescription = 'List of abbreviations and their meanings used throughout this document';
                const displayedPage = calculateSubsectionPage(sectionIndex, subsectionIndex, sections);
                tables.push({
                  tableNumber: tableCounter,
                  description: tableDescription,
                  sectionNumber: sectionNumber ?? 0, // First section uses 0
                  subsectionNumber: subsectionIndex + 1,
                  page: displayedPage
                });
                // Add table description
                content.push({
                  text: `Table ${tableCounter}: ${tableDescription}`,
                  style: 'tableCaption',
                  margin: [0, 6, 0, 6],
                  fontSize: 12 // Increased fontSize instead of bold
                });
                content.push(buildAbbreviationsTable());
              } else if (subsection.slug === 'tariffs' && tariffs.length > 0) {
                tableCounter++;
                const tableDescription = 'Energy source tariffs showing unit costs per source';
                const displayedPage = calculateSubsectionPage(sectionIndex, subsectionIndex, sections);
                tables.push({
                  tableNumber: tableCounter,
                  description: tableDescription,
                  sectionNumber: sectionNumber ?? 0, // First section uses 0
                  subsectionNumber: subsectionIndex + 1,
                  page: displayedPage
                });
                // Add table description
                content.push({
                  text: `Table ${tableCounter}: ${tableDescription}`,
                  style: 'tableCaption',
                  margin: [0, 6, 0, 6],
                  fontSize: 12 // Increased fontSize instead of bold
                });
                content.push(buildTariffsTable());
              } else if (subsection.slug === 'bills' && bills.length > 0) {
                tableCounter++;
                const periodText = getBillsPeriodText(bills);
                const tableDescription = `Energy consumption and cost for the last ${periodText}`;
                const displayedPage = calculateSubsectionPage(sectionIndex, subsectionIndex, sections);
                tables.push({
                  tableNumber: tableCounter,
                  description: tableDescription,
                  sectionNumber: sectionNumber ?? 0, // First section uses 0
                  subsectionNumber: subsectionIndex + 1,
                  page: displayedPage
                });
                // Calculate totals for the paragraph
                const totalEnergy = bills.reduce((sum, bill) => {
                  const energy = typeof bill.energy_consumption_kwh === 'number' 
                    ? bill.energy_consumption_kwh 
                    : parseFloat(bill.energy_consumption_kwh ?? '0');
                  return sum + (Number.isFinite(energy) ? energy : 0);
                }, 0);
                
                const totalCost = bills.reduce((sum, bill) => {
                  const cost = typeof bill.value === 'number' ? bill.value : parseFloat(bill.value ?? '0');
                  return sum + (Number.isFinite(cost) ? cost : 0);
                }, 0);

                // Calculate figure number (will be figureCounter + 1 if chart exists)
                const figureNum = billsChartDataUrl ? figureCounter + 1 : figureCounter;

                // Add paragraph before table
                content.push({
                  text: `The total annual electricity consumption is ${formatEnergy(totalEnergy)} kWh/${periodText}, which is equivalent to ${formatCurrency(totalCost)} NIS/${periodText}, table(${tableCounter}) shows the electricity consumption for the last ${periodText} and illustrated in figure (${figureNum}).`,
                  style: 'bodyText',
                  margin: [0, 0, 0, 12]
                });

                // Add table description
                content.push({
                  text: `Table ${tableCounter}: ${tableDescription}`,
                  style: 'tableCaption',
                  margin: [0, 6, 0, 6],
                  fontSize: 12 // Increased fontSize instead of bold
                });
                content.push(buildBillsTable());
                if (billsChartDataUrl) {
                  figureCounter++;
                  const figureCaption = `${tableDescription}`;
                  const figureLabel = `Figure ${figureCounter}: ${figureCaption}`;
                  // Calculate subsection page number (relative to content start, already accounts for Table of Figures)
                  // This is the displayed page number (cover and TOC are excluded from numbering)
                  const displayedPage = calculateSubsectionPage(sectionIndex, subsectionIndex, sections);
                  
                  // Track figure
                  figures.push({
                    figureNumber: figureCounter,
                    caption: figureCaption,
                    sectionNumber: sectionNumber ?? 0, // First section uses 0
                    subsectionNumber: subsectionIndex + 1,
                    page: displayedPage,
                    type: 'chart'
                  });
                  
                  content.push({
                    image: billsChartDataUrl,
                    width: 500,
                    alignment: 'center',
                    margin: [0, 12, 0, 6]
                  });
                  // Add caption under the figure
                  content.push({
                    text: figureLabel,
                    style: 'chartCaption',
                    alignment: 'center',
                    margin: [0, 0, 0, 12]
                  });
                  
                  // Add bills analysis if available (final text)
                  if (billsAnalysis) {
                    content.push({
                      text: billsAnalysis,
                      style: 'bodyText',
                      margin: [0, 0, 0, 12],
                      alignment: 'left'
                    });
                  }
                  // Add EUI and ECI equations after final text (moved from HVAC)
                  if (hvacEquationsDataUrl) {
                    content.push({
                      image: hvacEquationsDataUrl,
                      width: 500,
                      alignment: 'center',
                      margin: [0, 12, 0, 12]
                    });
                  } else {
                    content.push({
                      text: [
                        { text: 'EUI = ', style: 'bodyText' },
                        { text: '(Total Energy Consumed in MJ) / (Total Conditioned Space in m²)', style: 'bodyText', italics: true }
                      ],
                      margin: [0, 12, 0, 6],
                      alignment: 'left'
                    });
                    content.push({
                      text: '688,212 / 2216.4 = 310.5 MJ/m²',
                      style: 'bodyText',
                      margin: [0, 0, 0, 12],
                      alignment: 'left'
                    });
                    content.push({
                      text: [
                        { text: 'ECI = ', style: 'bodyText' },
                        { text: '(Total Energy Consumed in NIS) / (Total Conditioned Space in m²)', style: 'bodyText', italics: true }
                      ],
                      margin: [0, 12, 0, 6],
                      alignment: 'left'
                    });
                    content.push({
                      text: '133945.6 / 2216.4 = 60.43 NIS/m²',
                      style: 'bodyText',
                      margin: [0, 0, 0, 12],
                      alignment: 'left'
                    });
                  }
                } else {
                  content.push({
                    text: 'Bills overview chart is available in the document viewer.',
                    style: 'infoText',
                    margin: [0, 0, 0, 12]
                    // Removed italics to avoid font loading
                  });
                }
              } else if (subsection.slug === 'electricity_balance' && electricityBalance.length > 0) {
                // Introduction paragraph
                let introTableNum = tableCounter + 1;
                for (let sIdx = 0; sIdx <= sectionIndex; sIdx++) {
                  const sec = sections[sIdx];
                  if (sec.subsections) {
                    for (let ssIdx = 0; ssIdx < sec.subsections.length; ssIdx++) {
                      const ss = sec.subsections[ssIdx];
                      if (sIdx === sectionIndex && ssIdx === subsectionIndex) break;
                      if ((ss.slug === 'abbreviations' && abbreviations.length > 0) ||
                          (ss.slug === 'tariffs' && tariffs.length > 0) ||
                          (ss.slug === 'bills' && bills.length > 0) ||
                          (ss.slug === 'electricity_balance' && electricityBalance.length > 0) ||
                          (ss.slug === 'energy_balance' && energyBalanceTableData.length > 0) ||
                          (ss.slug && ss.slug.startsWith('device_category_') && 
                           deviceCategoryTables[parseInt(ss.slug.replace('device_category_', ''), 10)]?.rows.length > 0)) {
                        introTableNum++;
                      }
                    }
                  }
                }
                content.push({
                  text: `Electricity balance analysis identifies the distribution of electrical consumption across different load types within the facility. This analysis groups electrical devices by their category to determine which systems consume the most electricity. Table (${introTableNum}) shows all the electrical load types (device categories), their total consumption, and percentage from the total electricity consumption. The data is further illustrated in the figures below.`,
                  style: 'normal',
                  margin: [0, 0, 0, 12]
                });

                // Table
                tableCounter++;
                const tableDescription = 'Percentage of Energy Consumption in Different Systems Consumption';
                const displayedPage = calculateSubsectionPage(sectionIndex, subsectionIndex, sections);
                tables.push({
                  tableNumber: tableCounter,
                  description: tableDescription,
                  sectionNumber: sectionNumber ?? 0, // First section uses 0
                  subsectionNumber: subsectionIndex + 1,
                  page: displayedPage
                });
                content.push({
                  text: `Table ${tableCounter}: ${tableDescription}`,
                  style: 'tableCaption',
                  margin: [0, 6, 0, 6],
                  fontSize: 12
                });
                content.push(buildElectricityBalanceTable());

                // Pie chart
                if (electricityBalanceChartDataUrl) {
                  figureCounter++;
                  const figureCaption = 'Electricity Balance';
                  const figureLabel = `Figure ${figureCounter}: ${figureCaption}`;
                  
                  figures.push({
                    figureNumber: figureCounter,
                    caption: figureCaption,
                    sectionNumber: sectionNumber ?? 0, // First section uses 0
                    subsectionNumber: subsectionIndex + 1,
                    page: displayedPage,
                    type: 'chart'
                  });
                  
                  content.push({
                    image: electricityBalanceChartDataUrl,
                    width: 500,
                    alignment: 'center',
                    margin: [0, 12, 0, 6]
                  });
                  content.push({
                    text: figureLabel,
                    style: 'chartCaption',
                    alignment: 'center',
                    margin: [0, 0, 0, 12]
                  });
                }

                // Sankey chart
                if (electricityBalanceSankeyDataUrl) {
                  figureCounter++;
                  const figureCaption = 'Load Type Usage Percentage';
                  const figureLabel = `Figure ${figureCounter}: ${figureCaption}`;
                  
                  figures.push({
                    figureNumber: figureCounter,
                    caption: figureCaption,
                    sectionNumber: sectionNumber ?? 0, // First section uses 0
                    subsectionNumber: subsectionIndex + 1,
                    page: displayedPage,
                    type: 'chart'
                  });
                  
                  content.push({
                    image: electricityBalanceSankeyDataUrl,
                    width: 500,
                    alignment: 'center',
                    margin: [0, 12, 0, 6]
                  });
                  content.push({
                    text: figureLabel,
                    style: 'chartCaption',
                    alignment: 'center',
                    margin: [0, 0, 0, 12]
                  });
                }

                // Conclusion paragraph
                if (electricityBalanceAnalysis) {
                  content.push({
                    text: electricityBalanceAnalysis,
                    style: 'normal',
                    margin: [0, 12, 0, 0]
                  });
                }
              } else if (subsection.slug === 'energy_balance' && energyBalanceTableData.length > 0) {
                // Analysis paragraph first
                if (energyBalanceAnalysis) {
                  // Strip HTML tags from analysis text
                  const plainTextAnalysis = energyBalanceAnalysis.replace(/<[^>]*>/g, '').trim();
                  content.push({
                    text: plainTextAnalysis,
                    style: 'normal',
                    margin: [0, 0, 0, 12]
                  });
                }

                // Then the table
                let introTableNum = tableCounter + 1;
                for (let sIdx = 0; sIdx <= sectionIndex; sIdx++) {
                  const sec = sections[sIdx];
                  if (sec.subsections) {
                    for (let ssIdx = 0; ssIdx < sec.subsections.length; ssIdx++) {
                      const ss = sec.subsections[ssIdx];
                      if (sIdx === sectionIndex && ssIdx === subsectionIndex) break;
                      if ((ss.slug === 'abbreviations' && abbreviations.length > 0) ||
                          (ss.slug === 'tariffs' && tariffs.length > 0) ||
                          (ss.slug === 'bills' && bills.length > 0) ||
                          (ss.slug === 'electricity_balance' && electricityBalance.length > 0) ||
                          (ss.slug === 'energy_balance' && energyBalanceTableData.length > 0) ||
                          (ss.slug && ss.slug.startsWith('device_category_') && 
                           deviceCategoryTables[parseInt(ss.slug.replace('device_category_', ''), 10)]?.rows.length > 0)) {
                        introTableNum++;
                      }
                    }
                  }
                }

                tableCounter++;
                const tableDescription = 'Energy Balance Summary';
                const displayedPage = calculateSubsectionPage(sectionIndex, subsectionIndex, sections);
                tables.push({
                  tableNumber: tableCounter,
                  description: tableDescription,
                  sectionNumber: sectionNumber ?? 0, // First section uses 0
                  subsectionNumber: subsectionIndex + 1,
                  page: displayedPage
                });

                content.push({
                  text: `Table ${tableCounter}: ${tableDescription}`,
                  style: 'tableCaption',
                  margin: [0, 6, 0, 6],
                  fontSize: 12
                });
                
                // Build energy balance table
                const energyBalanceTableBody: any[] = [
                  [
                    { text: 'Energy Source', style: 'tableHeader', fillColor: '#228B22', color: '#ffffff' },
                    { text: 'Consumption', style: 'tableHeader', fillColor: '#228B22', color: '#ffffff', alignment: 'right' as const },
                    { text: 'Cost (NIS)', style: 'tableHeader', fillColor: '#228B22', color: '#ffffff', alignment: 'right' as const },
                    { text: 'Energy (kWh)', style: 'tableHeader', fillColor: '#228B22', color: '#ffffff', alignment: 'right' as const },
                    { text: 'Percentage', style: 'tableHeader', fillColor: '#228B22', color: '#ffffff', alignment: 'right' as const }
                  ],
                  ...energyBalanceTableData.map(row => {
                    const isTotal = row.sourceName === 'Total';
                    return [
                      { text: row.sourceName, fillColor: isTotal ? '#f0f0f0' : 'white', bold: isTotal },
                      { text: isTotal ? '-' : row.consumption.toLocaleString(), fillColor: isTotal ? '#f0f0f0' : 'white', alignment: 'right' as const, bold: isTotal },
                      { text: row.cost > 0 ? row.cost.toLocaleString() : '-', fillColor: isTotal ? '#f0f0f0' : 'white', alignment: 'right' as const, bold: isTotal },
                      { text: row.energyKwh > 0 ? row.energyKwh.toLocaleString() : '-', fillColor: isTotal ? '#f0f0f0' : 'white', alignment: 'right' as const, bold: isTotal },
                      { text: row.percentage > 0 ? `${row.percentage}%` : '-', fillColor: isTotal ? '#f0f0f0' : 'white', alignment: 'right' as const, bold: isTotal }
                    ];
                  })
                ];
                content.push({
                  table: {
                    headerRows: 1,
                    widths: ['*', 'auto', 'auto', 'auto', 'auto'],
                    body: energyBalanceTableBody
                  },
                  layout: {
                    hLineWidth: (i: number) => (i === 0 || i === energyBalanceTableBody.length) ? 1 : 0.5,
                    vLineWidth: () => 1,
                    hLineColor: () => '#000000',
                    vLineColor: () => '#000000',
                    paddingLeft: () => 8,
                    paddingRight: () => 8,
                    paddingTop: () => 8,
                    paddingBottom: () => 8
                  },
                  margin: [0, 0, 0, 12]
                });

                // Add pie chart if available
                if (energyBalanceChartDataUrl) {
                  figureCounter++;
                  const figureCaption = 'Energy Balance by Source';
                  const figureLabel = `Figure ${figureCounter}: ${figureCaption}`;
                  
                  figures.push({
                    figureNumber: figureCounter,
                    caption: figureCaption,
                    sectionNumber: sectionNumber ?? 0, // First section uses 0
                    subsectionNumber: subsectionIndex + 1,
                    page: displayedPage,
                    type: 'chart'
                  });
                  
                  content.push({
                    image: energyBalanceChartDataUrl,
                    width: 500,
                    alignment: 'center',
                    margin: [0, 12, 0, 6]
                  });
                  content.push({
                    text: figureLabel,
                    style: 'chartCaption',
                    alignment: 'center',
                    margin: [0, 0, 0, 12]
                  });
                }
              } else if (subsection.slug === 'general_recommendations') {
                // General Recommendations subsection
                if (generalRecommendations.length > 0) {
                  const recommendationsList = generalRecommendations.map(rec => rec.text);
                  content.push({
                    ul: recommendationsList,
                    style: 'list',
                    fontSize: 11,
                    margin: [0, 0, 0, 12],
                    lineHeight: 1.6
                  });
                } else {
                  content.push({
                    text: 'No general recommendations available. Please add recommendations in the property view.',
                    fontSize: 11,
                    margin: [0, 0, 0, 12],
                    italics: true,
                    color: '#666666'
                  });
                }
              } else if (subsection.slug === 'pf_factor_correction') {
                // PF Factor Correction subsection
                const pfHtml = subsection.content_html || DEFAULT_PF_FACTOR_CORRECTION_HTML;
                pushHtmlContent(content, pfHtml);
                // Electricity Consumption and Power Factor table
                const pfTableBody: ContentTable['table']['body'] = [
                  [
                    { text: 'Month', style: 'tableHeader', fillColor: '#228B22', color: '#ffffff' },
                    { text: 'P (kWh)', style: 'tableHeader', fillColor: '#228B22', color: '#ffffff', alignment: 'right' as const },
                    { text: 'Q (kVAR)', style: 'tableHeader', fillColor: '#228B22', color: '#ffffff', alignment: 'right' as const },
                    { text: 'S (kVA)', style: 'tableHeader', fillColor: '#228B22', color: '#ffffff', alignment: 'right' as const },
                    { text: 'PF', style: 'tableHeader', fillColor: '#228B22', color: '#ffffff', alignment: 'right' as const }
                  ],
                  ...PF_POWER_FACTOR_TABLE_ROWS.map((row, idx) => {
                    const isTotal = row.month === 'Total';
                    return [
                      { text: row.month, fillColor: isTotal ? '#f0f0f0' : 'white', bold: isTotal },
                      { text: row.p.toLocaleString(), fillColor: isTotal ? '#f0f0f0' : 'white', alignment: 'right' as const, bold: isTotal },
                      { text: row.q.toLocaleString(), fillColor: isTotal ? '#f0f0f0' : 'white', alignment: 'right' as const, bold: isTotal },
                      { text: row.s.toFixed(2), fillColor: isTotal ? '#f0f0f0' : 'white', alignment: 'right' as const, bold: isTotal },
                      { text: row.pf.toFixed(6), fillColor: isTotal ? '#f0f0f0' : 'white', alignment: 'right' as const, bold: isTotal }
                    ];
                  })
                ];
                content.push({
                  table: {
                    headerRows: 1,
                    widths: ['*', 'auto', 'auto', 'auto', 'auto'],
                    body: pfTableBody
                  },
                  layout: {
                    hLineWidth: (i: number) => (i === 0 || i === pfTableBody.length) ? 1 : 0.5,
                    vLineWidth: () => 1,
                    hLineColor: () => '#000000',
                    vLineColor: () => '#000000',
                    paddingLeft: () => 8,
                    paddingRight: () => 8,
                    paddingTop: () => 8,
                    paddingBottom: () => 8
                  },
                  margin: [0, 12, 0, 12]
                });
                // KVAR needed at Avg PF=0.88
                content.push({
                  text: 'At Avg PF=0.88 the KVAR needed will be:-',
                  fontSize: 11,
                  margin: [0, 12, 0, 4]
                });
                content.push({
                  text: 'KVAR needed = Real Power × Table Factor',
                  fontSize: 11,
                  margin: [0, 0, 0, 4]
                });
                content.push({
                  text: '= 191,170 × 0.114 = 21,793 KVAR',
                  fontSize: 11,
                  margin: [0, 0, 0, 12]
                });
                // KVAR needed at min PF=0.72
                content.push({
                  text: 'At min. PF=0.72 the KVAR needed will be:-',
                  fontSize: 11,
                  margin: [0, 0, 0, 4]
                });
                content.push({
                  text: 'KVAR needed = Real Power × Table Factor',
                  fontSize: 11,
                  margin: [0, 0, 0, 4]
                });
                content.push({
                  text: '= 191,170 × 0.538 = 102,849 KVAR',
                  fontSize: 11,
                  margin: [0, 0, 0, 12]
                });
              } else if (subsection.slug && subsection.slug.startsWith('device_category_')) {
                // Handle device category subsections
                const categoryId = parseInt(subsection.slug.replace('device_category_', ''), 10);
                const category = deviceCategories.find(cat => cat.id === categoryId);
                const categoryName = category?.name || 'Lighting';
                const tableData = deviceCategoryTables[categoryId];
                
                const isHvac = categoryName && (
                  categoryName.toLowerCase().includes('hvac') ||
                  categoryName.toLowerCase().includes('havac')
                );

                if (isHvac) {
                  const displayedPage = calculateSubsectionPage(sectionIndex, subsectionIndex, sections);
                  const hvacAggRows = hvacConsumptionByCategoryId[categoryId] ?? [];
                  // Add analysis intro if available
                  if (subsection.analysis_intro) {
                    content.push({
                      text: subsection.analysis_intro,
                      style: 'bodyText',
                      margin: [0, 0, 0, 12],
                      alignment: 'left'
                    });
                  }
                  if (hvacAggRows.length > 0) {
                    tableCounter++;
                    tables.push({
                      tableNumber: tableCounter,
                      description: 'HVAC Consumption',
                      sectionNumber: sectionNumber ?? 0,
                      subsectionNumber: subsectionIndex + 1,
                      page: displayedPage
                    });
                    content.push({
                      text: `Table ${tableCounter}: HVAC Consumption`,
                      style: 'tableCaption',
                      margin: [0, 6, 0, 6],
                      fontSize: 12
                    });
                    const hvacPdfTable = buildHvacConsumptionPdfTable(hvacAggRows);
                    if (hvacPdfTable) {
                      content.push(hvacPdfTable);
                    }
                  }
                  // Add AI-generated HVAC paragraph (HVAC section only)
                  if (hvacAnalysis) {
                    content.push({
                      text: hvacAnalysis,
                      style: 'bodyText',
                      margin: [0, 0, 0, 12],
                      alignment: 'left'
                    });
                  }
                  // Add analysis outro if available
                  if (subsection.analysis_outro) {
                    content.push({
                      text: subsection.analysis_outro,
                      style: 'bodyText',
                      margin: [0, 12, 0, 12],
                      alignment: 'left'
                    });
                  }
                } else if (tableData && tableData.rows.length > 0) {
                  const isCoolingRoomPdf = isCoolingRoomCategoryName(categoryName);
                  // Add analysis intro if available
                  if (subsection.analysis_intro) {
                    content.push({
                      text: subsection.analysis_intro,
                      style: 'bodyText',
                      margin: [0, 0, 0, 12],
                      alignment: 'left'
                    });
                  }

                  const displayedPage = calculateSubsectionPage(sectionIndex, subsectionIndex, sections);

                  if (!isCoolingRoomPdf) {
                    tableCounter++;
                    const tableDescription = `${categoryName} Consumption`;
                    tables.push({
                      tableNumber: tableCounter,
                      description: tableDescription,
                      sectionNumber: sectionNumber ?? 0, // First section uses 0
                      subsectionNumber: subsectionIndex + 1,
                      page: displayedPage
                    });

                    content.push({
                      text: `Table ${tableCounter}: ${tableDescription}`,
                      style: 'tableCaption',
                      margin: [0, 6, 0, 6],
                      fontSize: 12
                    });

                    const mainTable = buildDeviceCategoryTable(categoryId);
                    if (mainTable) {
                      content.push(mainTable);
                    }
                  }

                  if (isCoolingRoomPdf && tableData.rows.length > 0) {
                    const eqPdf = getCoolingRoomEquationSample(tableData.rows);
                    if (eqPdf) {
                      content.push({
                        text: 'Power (p) calculation:',
                        style: 'bodyText',
                        margin: [0, 12, 0, 4],
                        alignment: 'left',
                        bold: true,
                        fontSize: 11
                      });
                      content.push({
                        text: 'p = V × I × PF',
                        style: 'bodyText',
                        margin: [0, 0, 0, 4],
                        alignment: 'left',
                        fontSize: 11
                      });
                      content.push({
                        text: `= ${formatEquationNumber(eqPdf.v, 2)} × ${formatEquationNumber(eqPdf.i, 2)} × ${formatEquationNumber(eqPdf.pf, 3)}`,
                        style: 'bodyText',
                        margin: [0, 0, 0, 4],
                        alignment: 'left',
                        fontSize: 11
                      });
                      content.push({
                        text: `= ${formatEquationNumber(eqPdf.powerKw, 2)} kW`,
                        style: 'bodyText',
                        margin: [0, 0, 0, 12],
                        alignment: 'left',
                        fontSize: 11
                      });
                      content.push({
                        text: 'Energy (E) calculation:',
                        style: 'bodyText',
                        margin: [0, 0, 0, 4],
                        alignment: 'left',
                        bold: true,
                        fontSize: 11
                      });
                      content.push({
                        text: 'E = P × Operating Hour',
                        style: 'bodyText',
                        margin: [0, 0, 0, 4],
                        alignment: 'left',
                        fontSize: 11
                      });
                      content.push({
                        text: `= ${formatEquationNumber(eqPdf.powerKw, 2)} × ${formatEquationNumber(eqPdf.opHours, 0)}`,
                        style: 'bodyText',
                        margin: [0, 0, 0, 4],
                        alignment: 'left',
                        fontSize: 11
                      });
                      content.push({
                        text: `= ${formatEquationNumber(eqPdf.energyKwh, 0)} kWh`,
                        style: 'bodyText',
                        margin: [0, 0, 0, 10],
                        alignment: 'left',
                        fontSize: 11
                      });
                    } else {
                      content.push({
                        text: 'Power (W) is calculated as V × I × PF where voltage, current, and power factor are recorded for each device.',
                        style: 'bodyText',
                        margin: [0, 4, 0, 10],
                        fontSize: 10,
                        alignment: 'left'
                      });
                    }
                  }

                  // Add summary table
                  const summaryTable = buildDeviceCategorySummaryTable(categoryId);
                  if (summaryTable) {
                    // Number the summary table
                    tableCounter++;
                    const summaryTableDescription = `Total ${categoryName} Consumption`;
                    tables.push({
                      tableNumber: tableCounter,
                      description: summaryTableDescription,
                      sectionNumber: sectionNumber ?? 0, // First section uses 0
                      subsectionNumber: subsectionIndex + 1,
                      page: displayedPage
                    });

                    content.push({
                      text: `Table ${tableCounter}: ${summaryTableDescription}`,
                      style: 'tableCaption',
                      margin: [0, 12, 0, 6],
                      fontSize: 12
                    });
                    content.push(summaryTable);
                  }

                  // Add chart if available (pie chart for most categories, Sankey for electrical appliances)
                  const isElectricalAppliances = categoryName && 
                    categoryName.toLowerCase().includes('electrical appliances');
                  
                  const chartDataUrl = isElectricalAppliances 
                    ? deviceCategorySankeyDataUrls.get(categoryId)
                    : deviceCategoryChartDataUrls.get(categoryId);
                  
                  if (chartDataUrl && !isCoolingRoomPdf) {
                    figureCounter++;
                    const figureCaption = `${categoryName} Consumption`;
                    const figureLabel = `Figure ${figureCounter}: ${figureCaption}`;
                    
                  // Track figure
                  figures.push({
                    figureNumber: figureCounter,
                    caption: figureCaption,
                    sectionNumber: sectionNumber ?? 0, // First section uses 0
                    subsectionNumber: subsectionIndex + 1,
                    page: displayedPage,
                    type: 'chart'
                  });
                    
                    content.push({
                      image: chartDataUrl,
                      width: 500,
                      alignment: 'center',
                      margin: [0, 12, 0, 6]
                    });
                    // Add caption under the figure
                    content.push({
                      text: figureLabel,
                      style: 'chartCaption',
                      alignment: 'center',
                      margin: [0, 0, 0, 12]
                    });
                  }

                  // Add analysis outro if available
                  if (subsection.analysis_outro) {
                    content.push({
                      text: subsection.analysis_outro,
                      style: 'bodyText',
                      margin: [0, 12, 0, 12],
                      alignment: 'left'
                    });
                  }
                } else {
                  content.push({
                    text: `No device data available for ${categoryName}.`,
                    style: 'infoText',
                    margin: [0, 0, 0, 10]
                  });
                }
              } else if (subsection.slug && subsection.slug.startsWith('category_recommendations_')) {
                // Handle category recommendations using strategy manager
                const displayedPage = calculateSubsectionPage(sectionIndex, subsectionIndex, sections);
                const initialTableCount = tables.length;
                await subsectionStrategyManager.renderPdf(subsection, {
                  subsection,
                  content,
                  tableCounter,
                  figureCounter,
                  tables,
                  figures,
                  sectionNumber: sectionNumber ?? 0, // First section uses 0
                  subsectionIndex,
                  sectionIndex,
                  sections,
                  displayedPage,
                  propertyId: report?.property_id,
                });
                // Update tableCounter based on how many tables were added
                const tablesAdded = tables.length - initialTableCount;
                tableCounter += tablesAdded;
              } else if (subsection.subsection_type === 'pdf') {
                content.push({
                  text: 'PDF attachments are available in the web application.',
                  style: 'infoText',
                  margin: [0, 0, 0, 10]
                  // Removed italics to avoid font loading
                });
              } else if (subsection.subsection_type === 'images') {
                // Handle images - could be array of objects {base64, caption} or {path, caption}, or strings, JSON string, or null
                let imageData: Array<{ path?: string; base64?: string; caption?: string }> = [];
                if (Array.isArray(subsection.images)) {
                  // Check if it's an array of objects with base64/path/caption or just strings
                  imageData = subsection.images.map((img: any) => {
                    if (typeof img === 'string') {
                      // If it's a base64 string, use it directly
                      if (img.startsWith('data:image/')) {
                        return { base64: img };
                      }
                      return { path: img };
                    } else if (img && typeof img === 'object') {
                      // Support both base64 and path for backward compatibility
                      return { 
                        base64: img.base64, 
                        path: img.path, 
                        caption: img.caption 
                      };
                    } else {
                      return { path: String(img) };
                    }
                  });
                } else if (typeof subsection.images === 'string') {
                  const imagesString: string = subsection.images; // Store in variable to preserve type
                  try {
                    const parsed = JSON.parse(imagesString);
                    if (Array.isArray(parsed)) {
                      imageData = parsed.map((img: any) => {
                        if (typeof img === 'string') {
                          if (img.startsWith('data:image/')) {
                            return { base64: img };
                          }
                          return { path: img };
                        } else if (img && typeof img === 'object') {
                          return { 
                            base64: img.base64, 
                            path: img.path, 
                            caption: img.caption 
                          };
                        } else {
                          return { path: String(img) };
                        }
                      });
                    } else {
                      if (imagesString.startsWith('data:image/')) {
                        imageData = [{ base64: imagesString }];
                      } else {
                        imageData = [{ path: imagesString }];
                      }
                    }
                  } catch {
                    // If not JSON, treat as single image URL or base64
                    if (imagesString.startsWith('data:image/')) {
                      imageData = [{ base64: imagesString }];
                    } else {
                      imageData = [{ path: imagesString }];
                    }
                  }
                } else if (subsection.images) {
                  imageData = [{ path: String(subsection.images) }];
                }
                
                console.log('Processing images subsection:', subsection.id, 'Raw images:', subsection.images, 'Parsed data:', imageData);
                
                // Add text content before images if available
                if (subsection.content_html) {
                  pushHtmlContent(content, subsection.content_html);
                }
                
                if (imageData.length === 0) {
                  console.warn('No images found for subsection:', subsection.id);
                  content.push({
                    text: 'No images available for this subsection.',
                    style: 'infoText',
                    margin: [0, 0, 0, 10]
                    // Removed italics to avoid font loading
                  });
                } else {
                  for (const imageItem of imageData) {
                    try {
                      let dataUrl: string | null = null;
                      
                      // Use base64 directly if available, otherwise load from path
                      if (imageItem.base64) {
                        console.log('Using base64 image for PDF:', imageItem.base64.substring(0, 50) + '...');
                        dataUrl = imageItem.base64;
                      } else if (imageItem.path) {
                        console.log('Loading image for PDF:', imageItem.path);
                        dataUrl = await resolveImageData(imageItem.path);
                      }
                      
                      if (dataUrl && dataUrl.startsWith('data:image/')) {
                        const imageSource = imageItem.base64 ? 'base64' : (imageItem.path || 'unknown');
                        console.log('Image loaded successfully for PDF:', imageSource, 'Data URL length:', dataUrl.length, 'Format:', dataUrl.substring(0, 30) + '...');
                        // Ensure it's a valid base64 data URL for pdfmake
                        // pdfmake expects data URLs in format: data:image/type;base64,base64data
                        // Track figure before adding image
                        figureCounter++;
                        const imageCaption = imageItem.caption || 'Image';
                        const figureLabel = `Figure ${figureCounter}: ${imageCaption}`;
                        const displayedPage = calculateSubsectionPage(sectionIndex, subsectionIndex, sections);
                        
                        // Track figure
                        figures.push({
                          figureNumber: figureCounter,
                          caption: imageCaption,
                          sectionNumber: sectionNumber ?? 0, // First section uses 0
                          subsectionNumber: subsectionIndex + 1,
                          page: displayedPage,
                          type: 'image'
                        });
                        
                        if (!dataUrl.includes(';base64,')) {
                          console.warn('Data URL missing base64 marker, attempting to fix');
                          // Try to fix the format if needed
                          const fixedUrl = dataUrl.replace('data:image/', 'data:image/').replace(',', ';base64,');
                          content.push({
                            image: fixedUrl,
                            width: 420,
                            alignment: 'center',
                            margin: [0, 10, 0, 10]
                          });
                        } else {
                          // Use the data URL directly
                          content.push({
                            image: dataUrl,
                            width: 420,
                            alignment: 'center',
                            margin: [0, 10, 0, 10]
                          });
                        }
                        
                        // Add caption under the image
                        content.push({
                          text: figureLabel,
                          alignment: 'center',
                          margin: [0, 0, 0, 10],
                          fontSize: 10,
                          color: '#666666'
                          // Removed italics to avoid font loading
                        });
                      } else {
                        console.warn('Failed to load image for PDF - invalid data URL:', imageItem.path, 'Data URL:', dataUrl ? dataUrl.substring(0, 50) + '...' : 'null');
                        content.push({
                          text: `[Image could not be loaded: ${imageItem.path}]`,
                          style: 'infoText',
                          margin: [0, 0, 0, 10],
                          color: '#999999'
                          // Removed italics to avoid font loading
                        });
                      }
                    } catch (error) {
                      console.error('Error loading image for PDF:', imageItem.path, error);
                      content.push({
                        text: `[Error loading image: ${imageItem.path}]`,
                        style: 'infoText',
                        margin: [0, 0, 0, 10],
                        color: '#ff0000'
                        // Removed italics to avoid font loading
                      });
                    }
                  }
                }
              } else if (subsection.content_html) {
                pushHtmlContent(content, subsection.content_html);
              } else {
                const subsectionAny = subsection as unknown as Record<string, unknown>;
                const rawContent =
                  (subsectionAny?.content_text as string | undefined) ??
                  (subsectionAny?.content_plain as string | undefined) ??
                  (subsectionAny?.content as string | undefined) ??
                  null;

                if (rawContent) {
                  content.push({
                    text: rawContent,
                    style: 'bodyText',
                    margin: [0, 0, 0, 10]
                  });
                } else {
                  content.push({
                    text: 'No content available for this subsection.',
                    style: 'infoText',
                    margin: [0, 0, 0, 10]
                    // Removed italics to avoid font loading
                  });
                }
              }
            }
          } else {
            content.push({
              text: 'No subsections available.',
              style: 'infoText',
              margin: [0, 0, 0, 10]
              // Removed italics to avoid font loading
            });
          }
        }
      } else {
        content.push({
          text: 'No sections available in this document.',
          style: 'infoText'
          // Removed italics to avoid font loading
        });
      }

      // Insert Table of Figures after TOC if figures exist
      if (figures.length > 0 && tocEndIndex > -1) {
        const figuresTocBody: any[] = [];
        
        figures.forEach((figure) => {
          figuresTocBody.push([
            { 
              text: `Figure ${figure.figureNumber}: ${figure.caption}`, 
              style: 'tocSection',
              margin: [0, 4, 0, 4]
            },
            {
              text: `${figure.page}`,
              style: 'tocPage',
              alignment: 'right',
              margin: [0, 4, 0, 4]
            }
          ]);
        });

        const figuresTocTable: ContentTable = {
          table: {
            headerRows: 0,
            widths: ['*', 'auto'],
            body: figuresTocBody
          },
          layout: 'noBorders',
          margin: [0, 20, 0, 0]
        };

        const tableOfFiguresContent: Content[] = [
          {
            text: 'Table of Figures',
            style: 'sectionHeader',
            alignment: 'center',
            margin: [0, 40, 0, 30]
          },
          figuresTocTable,
          { text: '', pageBreak: 'after' }
        ];

        // Insert Table of Figures right after TOC
        content.splice(tocEndIndex, 0, ...tableOfFiguresContent);
        tocEndIndex += tableOfFiguresContent.length; // Update position for Table of Tables
      }
      
      // Insert Table of Tables after Table of Figures (or after TOC if no figures)
      if (tables.length > 0 && tocEndIndex > -1) {
        const tablesTocBody: any[] = [];
        
        tables.forEach((table) => {
          tablesTocBody.push([
            { 
              text: `Table ${table.tableNumber}: ${table.description}`, 
              style: 'tocSection',
              margin: [0, 4, 0, 4]
            },
            {
              text: `${table.page}`,
              style: 'tocPage',
              alignment: 'right',
              margin: [0, 4, 0, 4]
            }
          ]);
        });

        const tablesTocTable: ContentTable = {
          table: {
            headerRows: 0,
            widths: ['*', 'auto'],
            body: tablesTocBody
          },
          layout: 'noBorders',
          margin: [0, 20, 0, 0]
        };

        const tableOfTablesContent: Content[] = [
          {
            text: 'Table of Tables',
            style: 'sectionHeader',
            alignment: 'center',
            margin: [0, 40, 0, 30]
          },
          tablesTocTable,
          { text: '', pageBreak: 'after' }
        ];

        // Insert Table of Tables right after Table of Charts (or after TOC if no charts)
        content.splice(tocEndIndex, 0, ...tableOfTablesContent);
      }

      const documentTitle = report?.report_title || doc?.title || 'Energy Audit Report';

  const hasCoverPage = !!report;
  const hasTOC = hasCoverPage && sections && sections.length > 0;
  
  
  const docDefinition: any = {
    info: {
      title: documentTitle
    },
    pageSize: 'A4',
    pageMargins: [40, 120, 40, 60], // Top margin set to 120px for content padding (header is positioned absolutely above this)
    header: (currentPage: number) => {
      if (!headerImageData) {
        return { text: '' };
      }

      // Show header on all pages including cover page
      // Size header to fit in normal A4 printing area (515px width with 40px margins)
      // Using 450px width to be a bit smaller than full content width, maintaining aspect ratio
      const headerWidth = 450;
      // Center the header horizontally: (595 - 450) / 2 = 72.5px from left
      const headerX = (595 - headerWidth) / 2;
      // Add printable margin from top (40px to match page margins)
      const headerY = 40;

      // Header with absolute positioning, centered horizontally with top margin
      // This positions it independently of page margins but respects printable area
      return {
        stack: [
          {
            image: headerImageData,
            width: headerWidth,
            alignment: 'center',
            margin: [0, 0, 0, 0]
          }
        ],
        // Absolute positioning: centered horizontally, y=40 for printable top margin
        absolutePosition: { x: headerX, y: headerY },
        margin: [0, 0, 0, 0]
      };
    },
    footer: (currentPage: number, pageCount: number) => {
      // Exclude cover page (page 1) and TOC page (page 2) from numbering
      // Table of Figures (page 3) and Table of Tables (page 4) ARE included in page numbering
      if (hasCoverPage && currentPage === 1) {
        // Return empty footer for cover page
        return {
          text: '',
          alignment: 'center',
          margin: [0, 0, 0, 20],
          fontSize: 9,
          color: '#555555'
        };
      }
      
      if (hasTOC && currentPage === 2) {
        // Return empty footer for TOC page
        return {
          text: '',
          alignment: 'center',
          margin: [0, 0, 0, 20],
          fontSize: 9,
          color: '#555555'
        };
      }
      
      // For pages after cover and TOC, adjust numbering
      // Cover (1) + TOC (1) = subtract 2 from page number
      // Table of Figures (page 3) gets number "1", Table of Tables (page 4) gets number "2", first section (page 5) gets number "3", etc.
      const displayPage = hasTOC ? currentPage - 2 : (hasCoverPage ? currentPage - 1 : currentPage);
      
      return {
        text: `${displayPage}`,
        alignment: 'center',
        margin: [0, 0, 0, 20],
        fontSize: 9,
        color: '#555555'
      };
    },
    content,
    styles: {
      coverTitle: { fontSize: 28, color: '#228B22' }, // Increased fontSize instead of bold
      coverSubtitle: { fontSize: 14, color: '#555555' },
      sectionHeader: { fontSize: 20, color: '#228B22' }, // Increased fontSize instead of bold
      subsectionHeader: { fontSize: 15, color: '#4a4a4a' }, // Increased fontSize instead of bold
      bodyText: { fontSize: 11, lineHeight: 1.4 },
      infoText: { fontSize: 11, color: '#666666' },
      tableHeader: {
        fontSize: 11, // Increased fontSize instead of bold
        fillColor: '#228B22',
        color: '#ffffff',
        alignment: 'left',
        margin: [4, 6, 4, 6]
      },
      tableCell: { margin: [4, 6, 4, 6], fontSize: 10 },
      tableCaption: {
        fontSize: 12, // Increased fontSize instead of bold
        color: '#333333',
        margin: [0, 6, 0, 6]
      },
      tocHeader: {
        fontSize: 13, // Increased fontSize instead of bold
        color: '#228B22',
        margin: [0, 8, 0, 8]
      },
      tocSection: {
        fontSize: 12, // Increased fontSize instead of bold
        color: '#333333',
        margin: [0, 4, 0, 4]
      },
      tocSubsection: {
        fontSize: 10,
        color: '#555555',
        margin: [20, 2, 0, 2]
      },
      tocPage: {
        fontSize: 11,
        color: '#333333',
        margin: [0, 4, 0, 4]
      },
      tocDots: {
        fontSize: 6,
        color: '#999999'
      },
      chartCaption: {
        fontSize: 10,
        color: '#666666'
        // Removed italics to avoid font loading
      }
    },
    defaultStyle: {
      fontSize: 11,
      lineHeight: 1.4,
      color: '#333333',
      font: 'Roboto' // Roboto is always available from vfs_fonts
    },
  };

      // Roboto is always configured, so we don't need to clean font references
      const cleanedDocDefinition = hasRobotoFonts() ? docDefinition : removeFontReferences(docDefinition);
      
      // Generate PDF with properly configured fonts
      // Fonts are configured in src/utils/pdfmakeConfig.ts
        const pdfDoc = pdfMake.createPdf(cleanedDocDefinition);
        pdfDoc.download(`${documentTitle.replace(/\s+/g, '_')}.pdf`);
        showNotification('PDF generated successfully!', 'success');
    } catch (error) {
      console.error('PDF generation error:', error);
      showNotification(error instanceof Error ? error.message : 'Failed to generate PDF', 'error');
    }
  };

  // Subsection management
  function handleAddSubsectionClick(sectionId: number) {
    console.log('handleAddSubsectionClick called with sectionId:', sectionId);
    console.log('doc:', doc);
    if (!doc) {
      console.log('No doc, returning early');
      return;
    }
    console.log('Setting pendingSectionId and showing modal');
    setPendingSectionId(sectionId);
    setModalScreen('select');
    setShowSubsectionTypeModal(true);
    console.log('Modal state set to true, showSubsectionTypeModal should be:', true);
  }

  async function handleSubsectionTypeSelect(selectedType: string) {
    if (!doc || !pendingSectionId) return;
    
    const selectedDeviceCategory = deviceCategories.find((category) => category.slug === selectedType);
    const isCategoryRecommendations = selectedType.startsWith('category_recommendations_');
    const isFixedType = ['summary', 'introduction', 'abbreviations', 'tariffs', 'bills', 'electricity_balance', 'energy_balance', 'general_recommendations', 'pf_factor_correction'].includes(selectedType) || !!selectedDeviceCategory || isCategoryRecommendations;
    
    if (isFixedType) {
      // Add fixed subsection directly
      setShowSubsectionTypeModal(false);
      setSaving(true);
      try {
        const fixedTitles: Record<string, string> = {
          'summary': 'Summary',
          'introduction': 'Introduction',
          'abbreviations': 'Abbreviations',
          'tariffs': 'Tariffs',
          'bills': 'Understanding Energy Bills',
          'electricity_balance': 'Electricity Balance',
          'energy_balance': 'Energy Balance',
          'general_recommendations': 'General Recommendations',
          'pf_factor_correction': 'PF Factor Correction'
        };
        let subsectionTitle = fixedTitles[selectedType];
        let subsectionSlug = selectedType;

        if (selectedDeviceCategory) {
          subsectionTitle = `${selectedDeviceCategory.name} System`;
          subsectionSlug = selectedDeviceCategory.slug;
        } else if (isCategoryRecommendations) {
          const categoryId = parseInt(selectedType.replace('category_recommendations_', ''), 10);
          const category = deviceCategories.find(cat => cat.id === categoryId);
          subsectionTitle = `${category?.name || 'Category'} Recommendations`;
          subsectionSlug = selectedType;
        }

        if (!subsectionTitle) {
          showNotification("Unknown subsection type selected", 'error');
          setSaving(false);
          setPendingSectionId(null);
          setModalScreen('select');
          return;
        }

        await addSubsection(doc.id, {
          section_id: pendingSectionId,
          title: subsectionTitle,
          subsection_type: 'text',
          slug: subsectionSlug,
          content_html: subsectionSlug === 'pf_factor_correction' ? DEFAULT_PF_FACTOR_CORRECTION_HTML : '',
          is_published: true,
        });
        await load();
        showNotification("Subsection added successfully", 'success');
      } catch (e: any) {
        showNotification(e?.message ?? "Failed to add subsection", 'error');
      } finally {
        setSaving(false);
        setPendingSectionId(null);
        setModalScreen('select');
      }
    } else {
      // Show form screen for text/images/pdf
      setSelectedTypeForForm(selectedType);
      setNewSubsectionType(selectedType as SubsectionType);
      setNewSubsectionTitle('');
      setNewSubsectionContent('');
      setNewSubsectionImages([]);
      setNewSubsectionImagesText('');
      setNewSubsectionPdf(null);
      setEditingSubsection(null);
      setModalScreen('form');
    }
  }

  async function handleSaveSubsectionForm() {
    if (!doc || !pendingSectionId) return;
    
    if (newSubsectionType === 'text' && !newSubsectionContent.trim()) {
      showNotification("Content is required for text subsections", 'error');
      return;
    }
    // Only require images when creating new, not when editing (images already exist)
    if (newSubsectionType === 'images' && newSubsectionImages.length === 0 && !editingSubsection) {
      showNotification("At least one image is required for image subsections", 'error');
      return;
    }
    if (newSubsectionType === 'pdf' && !newSubsectionPdf) {
      showNotification("PDF file is required for PDF subsections", 'error');
      return;
    }

    setSaving(true);
    try {
      if (editingSubsection) {
        // Update existing subsection
        await updateSubsection(doc.id, editingSubsection.id, {
          title: newSubsectionTitle || null,
          content_html: newSubsectionType === 'text' ? newSubsectionContent : (newSubsectionType === 'images' ? newSubsectionImagesText : ''),
          images: newSubsectionType === 'images' && newSubsectionImages.length > 0 ? newSubsectionImages : undefined,
          pdf_file: newSubsectionType === 'pdf' ? (newSubsectionPdf || undefined) : undefined,
        });
        showNotification("Subsection updated successfully", 'success');
      } else {
        // Create new subsection
        await addSubsection(doc.id, {
          section_id: pendingSectionId,
          title: newSubsectionTitle || null,
          subsection_type: newSubsectionType,
          content_html: newSubsectionType === 'text' ? newSubsectionContent : (newSubsectionType === 'images' ? newSubsectionImagesText : ''),
          images: newSubsectionType === 'images' ? newSubsectionImages : undefined,
          pdf_file: newSubsectionType === 'pdf' ? (newSubsectionPdf || undefined) : undefined,
          is_published: true,
        });
        showNotification("Subsection added successfully", 'success');
      }
      
      // Reset form
      setNewSubsectionSectionId(null);
      setNewSubsectionTitle("");
      setNewSubsectionContent("");
      setNewSubsectionImages([]);
      setNewSubsectionImagesText("");
      setNewSubsectionPdf(null);
      setEditingSubsection(null);
      setShowSubsectionTypeModal(false);
      setModalScreen('select');
      setSelectedTypeForForm(null);
      setPendingSectionId(null);
      await load();
    } catch (e: any) {
      showNotification(e?.message ?? (editingSubsection ? "Failed to update subsection" : "Failed to add subsection"), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function addNewSubsection() {
    if (!doc || !newSubsectionSectionId) return;
    if (newSubsectionType === 'text' && !newSubsectionContent.trim()) {
      showNotification("Content is required for text subsections", 'error');
      return;
    }
    if (newSubsectionType === 'images' && newSubsectionImages.length === 0) {
      showNotification("At least one image is required for image subsections", 'error');
      return;
    }
    if (newSubsectionType === 'pdf' && !newSubsectionPdf) {
      showNotification("PDF file is required for PDF subsections", 'error');
      return;
    }

    setSaving(true);
    try {
      await addSubsection(doc.id, {
        section_id: newSubsectionSectionId,
        title: newSubsectionTitle || null,
        subsection_type: newSubsectionType,
        content_html: newSubsectionType === 'text' ? newSubsectionContent : (newSubsectionType === 'images' ? newSubsectionImagesText : ''),
        images: newSubsectionType === 'images' ? newSubsectionImages : undefined,
        pdf_file: newSubsectionType === 'pdf' ? (newSubsectionPdf || undefined) : undefined,
        is_published: true,
      });
      setNewSubsectionSectionId(null);
      setNewSubsectionTitle("");
      setNewSubsectionContent("");
      setNewSubsectionImages([]);
      setNewSubsectionImagesText("");
      setNewSubsectionPdf(null);
      await load();
      showNotification("Subsection added successfully", 'success');
    } catch (e: any) {
      showNotification(e?.message ?? "Failed to add subsection", 'error');
    } finally {
      setSaving(false);
    }
  }

  async function editSubsection(subsection: DocumentSubsection) {
    if (!doc) return;
    
    // For images subsections, open the modal form to edit all fields
    if (subsection.subsection_type === 'images') {
      setEditingSubsection(subsection);
      setPendingSectionId(subsection.section_id || null);
      setSelectedTypeForForm(subsection.subsection_type);
      setNewSubsectionType(subsection.subsection_type);
      setNewSubsectionTitle(subsection.title || '');
      setNewSubsectionImagesText(subsection.content_html || '');
      setNewSubsectionImages([]); // Images are already stored, we'll handle updates separately
      setNewSubsectionPdf(null);
      setModalScreen('form');
      setShowSubsectionTypeModal(true);
      return;
    }
    
    // For other types, use simple prompt for title
    const title = prompt("Subsection title (leave empty for none)", subsection.title ?? "") ?? subsection.title ?? "";
    setSaving(true);
    try {
      await updateSubsection(doc.id, subsection.id, { title });
      await load();
      showNotification("Subsection updated successfully", 'success');
    } catch (e: any) {
      showNotification(e?.message ?? "Failed to update subsection", 'error');
    } finally {
      setSaving(false);
    }
  }

  async function removeSubsection(subsection: DocumentSubsection) {
    if (!doc) return;
    
    if (!window.confirm(`Delete subsection "${subsection.title || 'Untitled'}"?`)) return;
    setSaving(true);
    try {
      await deleteSubsection(doc.id, subsection.id);
      // Update local state instead of reloading
      setSections(prevSections => 
        prevSections.map(section => {
          if (section.subsections) {
            return {
              ...section,
              subsections: section.subsections.filter(ss => ss.id !== subsection.id)
            };
          }
          return section;
        })
      );
      showNotification("Subsection deleted successfully", 'success');
    } catch (e: any) {
      showNotification(e?.message ?? "Failed to delete subsection", 'error');
    } finally {
      setSaving(false);
    }
  }

  async function moveSubsection(subsectionId: number, sectionId: number, direction: -1 | 1) {
    if (!doc) return;
    const section = sections.find(s => s.id === sectionId);
    if (!section || !section.subsections) return;
    
    const currentIndex = section.subsections.findIndex(s => s.id === subsectionId);
    if (currentIndex === -1) return;
    const newIndex = currentIndex + direction;
    if (newIndex < 0 || newIndex >= section.subsections.length) return;

    const newSubsections = [...section.subsections];
    [newSubsections[currentIndex], newSubsections[newIndex]] = [newSubsections[newIndex], newSubsections[currentIndex]];
    
    // Optimistically update the UI
    setSections(prevSections => 
      prevSections.map(s => 
        s.id === sectionId 
          ? { ...s, subsections: newSubsections }
          : s
      )
    );
    
    setSaving(true);
    try {
      await setSubsectionOrder(doc.id, newSubsections.map(s => s.id));
      showNotification("Subsection reordered successfully", 'success');
    } catch (e: any) {
      // Revert optimistic update on error
      await load();
      showNotification(e?.message ?? "Failed to reorder subsection", 'error');
    } finally {
      setSaving(false);
    }
  }

  async function moveSubsectionToSection(subsectionId: number, fromSectionId: number, toSectionId: number) {
    if (!doc) return;
    if (fromSectionId === toSectionId) return;
    setSaving(true);
    try {
      await moveSubsectionSection(doc.id, subsectionId, toSectionId);

      setSections((prevSections) => {
        if (!prevSections || prevSections.length === 0) {
          return prevSections;
        }

        let movedSubsection: DocumentSubsection | null = null;

        const withoutOld = prevSections.map((section) => {
          if (section.id !== fromSectionId || !section.subsections) {
            return section;
          }

          const remaining = section.subsections.filter((ss) => {
            if (ss.id === subsectionId) {
              movedSubsection = { ...ss };
              return false;
            }
            return true;
          });

          return { ...section, subsections: remaining };
        });

        if (!movedSubsection) {
          return prevSections;
        }

        const movingSubsection: DocumentSubsection = {
          ...(movedSubsection as DocumentSubsection),
          section_id: toSectionId,
        };

        return withoutOld.map((section) => {
          if (section.id !== toSectionId) {
            return section;
          }

          const existingSubsections: DocumentSubsection[] = section.subsections ? [...section.subsections] : [];
          const updatedSubsections = [...existingSubsections, movingSubsection];
          return { ...section, subsections: updatedSubsections };
        });
      });

      showNotification("Subsection moved successfully", 'success');
    } catch (e: any) {
      console.error('Error moving subsection:', e);
      showNotification(e?.message ?? "Failed to move subsection", 'error');
    } finally {
      setSaving(false);
    }
  }

  const baseFixedSubsectionOptions = useMemo(() => [
    { value: 'summary', label: 'Summary (Fixed)', category: 'fixed' },
    { value: 'introduction', label: 'Introduction (Fixed)', category: 'fixed' },
    { value: 'abbreviations', label: 'Abbreviations (Fixed)', category: 'fixed' },
    { value: 'tariffs', label: 'Tariffs (Fixed)', category: 'fixed' },
    { value: 'bills', label: 'Understanding Energy Bills (Fixed)', category: 'fixed' },
    { value: 'electricity_balance', label: 'Electricity Balance (Fixed)', category: 'fixed' },
    { value: 'energy_balance', label: 'Energy Balance (Fixed)', category: 'fixed' },
    { value: 'general_recommendations', label: 'General Recommendations (Fixed)', category: 'fixed' },
    { value: 'pf_factor_correction', label: 'PF Factor Correction (Fixed)', category: 'fixed' },
  ], []);

  const deviceCategoryOptions = useMemo(() => 
    deviceCategories.map((category) => ({
      value: category.slug,
      label: `${category.name} System (Fixed)`,
      category: 'deviceCategory',
      categoryId: category.id,
    }))
  , [deviceCategories]);

  const categoryRecommendationsOptions = useMemo(() => 
    deviceCategories.map((category) => ({
      value: `category_recommendations_${category.id}`,
      label: `${category.name} Recommendations (Fixed)`,
      category: 'categoryRecommendations',
      categoryId: category.id,
    }))
  , [deviceCategories]);

  const regularSubsectionOptions = useMemo(() => [
    { value: 'text', label: 'Text', category: 'regular' },
    { value: 'images', label: 'Images', category: 'regular' },
    { value: 'pdf', label: 'PDF', category: 'regular' },
  ], []);

  const subsectionTypeOptions = useMemo(() => [
    ...baseFixedSubsectionOptions,
    ...deviceCategoryOptions,
    ...categoryRecommendationsOptions,
    ...regularSubsectionOptions,
  ], [baseFixedSubsectionOptions, deviceCategoryOptions, categoryRecommendationsOptions, regularSubsectionOptions]);

  // Get all used fixed type slugs from existing subsections
  const usedFixedTypes = useMemo(() => {
    const used = new Set<string>();
    sections.forEach(section => {
      section.subsections?.forEach(subsection => {
        if (subsection.slug) {
          used.add(subsection.slug);
        }
      });
    });
    return used;
  }, [sections]);

  // Filter out used fixed types
  const availableFixedTypes = useMemo(() => 
    subsectionTypeOptions.filter(opt => 
      opt.category !== 'regular' && !usedFixedTypes.has(opt.value)
    ), [subsectionTypeOptions, usedFixedTypes]
  );
  const regularTypes = useMemo(() => 
    subsectionTypeOptions.filter(opt => opt.category === 'regular'), [subsectionTypeOptions]
  );

  // Memoize RichEditor to prevent unmounting - only recreate when type/screen changes, not on content changes
  const richEditorElement = useMemo(() => {
    if (newSubsectionType !== 'text' || modalScreen !== 'form') return null;
    return (
      <div 
        key={`rich-editor-wrapper-${pendingSectionId}-${selectedTypeForForm}`}
        style={{ display: 'block', position: 'relative' }}
      >
        <label className="block text-sm font-medium text-gray-700 mb-2">Content</label>
        <div 
          onFocus={(e) => e.stopPropagation()}
          onBlur={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          style={{ minHeight: '200px', position: 'relative', zIndex: 1 }}
        >
          <RichEditor
            value={newSubsectionContent}
            onChange={setNewSubsectionContent}
          />
        </div>
      </div>
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newSubsectionType, modalScreen, pendingSectionId, selectedTypeForForm]);

  console.log('Render - showSubsectionTypeModal:', showSubsectionTypeModal);
  console.log('Render - typeof document:', typeof document);
  console.log('Render - document.body:', typeof document !== 'undefined' ? document.body : 'undefined');

  if (loading) return <div className="p-4"><p>Loading…</p></div>;
  if (error) return <div className="p-4"><p className="text-red-600">{error}</p></div>;
  if (!doc) return <div className="p-4"><p>Not found.</p></div>;

  const modalElement = showSubsectionTypeModal ? (
    <div 
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
        padding: '20px'
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setShowSubsectionTypeModal(false);
          setPendingSectionId(null);
        }
      }}
    >
      <div 
        className="bg-white rounded-lg shadow-2xl flex flex-col" 
        onClick={(e) => e.stopPropagation()}
        style={{
          maxHeight: '90vh',
          width: '100%',
          maxWidth: modalScreen === 'form' ? '800px' : '500px',
          margin: '0 auto'
        }}
      >
        {modalScreen === 'select' ? (
          <>
            {/* Modal Header */}
            <div 
              className="pr-6 py-4 border-b border-gray-200"
              style={{
                paddingLeft: '20px'
              }}
            >
              <h3 className="text-2xl font-semibold text-gray-800">Select Subsection Type</h3>
            </div>
            
            {/* Modal Body */}
            <div 
              className="pr-6 py-4 overflow-y-auto"
              style={{
                flex: '1 1 auto',
                maxHeight: 'calc(90vh - 140px)',
                paddingLeft: '40px'
              }}
            >
              <div className="space-y-4">
                {availableFixedTypes.length > 0 && (
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-3 uppercase tracking-wide">Fixed Types</label>
                    <div className="grid grid-cols-2 gap-2">
                      {availableFixedTypes.map((option) => (
                        <button
                          key={option.value}
                          type="button"
                          onClick={() => handleSubsectionTypeSelect(option.value)}
                          className="text-left px-3 py-2 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-all duration-200 hover:shadow-sm hover:border-blue-300 text-sm font-medium text-gray-700"
                        >
                          {option.label.replace(' (Fixed)', '')}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-3 uppercase tracking-wide">Regular Types</label>
                  <div className="grid grid-cols-2 gap-2">
                    {regularTypes.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => handleSubsectionTypeSelect(option.value)}
                        className="text-left px-3 py-2 bg-gray-50 hover:bg-gray-100 border border-gray-200 rounded-lg transition-all duration-200 hover:shadow-sm hover:border-gray-300 text-sm font-medium text-gray-700"
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
            
            {/* Modal Footer */}
            <div 
              className="pr-6 py-4 border-t border-gray-200"
              style={{
                paddingLeft: '20px'
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setShowSubsectionTypeModal(false);
                  setPendingSectionId(null);
                  setModalScreen('select');
                }}
                className="w-full px-4 py-2.5 bg-gray-200 hover:bg-gray-300 text-gray-700 rounded-lg transition-all duration-200 font-semibold hover:shadow-md"
              >
                Cancel
              </button>
            </div>
          </>
        ) : (
          <>
            {/* Form Screen Header */}
            <div 
              className="pr-6 py-4 border-b border-gray-200 flex items-center gap-3"
              style={{
                paddingLeft: '20px'
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setModalScreen('select');
                  setSelectedTypeForForm(null);
                  setNewSubsectionTitle('');
                  setNewSubsectionContent('');
                  setNewSubsectionImages([]);
                  setNewSubsectionImagesText('');
                  setNewSubsectionPdf(null);
                  setEditingSubsection(null);
                }}
                className="px-3 py-1 bg-gray-200 hover:bg-gray-300 rounded text-sm font-medium"
              >
                &larr; Back
              </button>
              <h3 className="text-2xl font-semibold text-gray-800">
                {editingSubsection ? 'Edit' : 'Add'} {selectedTypeForForm === 'text' ? 'Text' : selectedTypeForForm === 'images' ? 'Images' : 'PDF'} Subsection
              </h3>
            </div>
            
            {/* Form Screen Body */}
            <div 
              className="pr-6 py-4 overflow-y-auto"
              style={{
                flex: '1 1 auto',
                maxHeight: 'calc(90vh - 140px)',
                paddingLeft: '40px'
              }}
              onClick={(e) => e.stopPropagation()}
              onFocus={(e) => e.stopPropagation()}
            >
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Title (Optional)</label>
                  <input
                    type="text"
                    value={newSubsectionTitle}
                    onChange={(e) => {
                      e.stopPropagation();
                      setNewSubsectionTitle(e.target.value);
                    }}
                    onFocus={(e) => e.stopPropagation()}
                    onBlur={(e) => e.stopPropagation()}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="Enter subsection title"
                  />
                </div>

                {richEditorElement}

                {newSubsectionType === 'images' && (
                  <div>
                    <div className="mb-4">
                      <label className="block text-sm font-medium text-gray-700 mb-2">Text before images (optional)</label>
                      <div 
                        onFocus={(e) => e.stopPropagation()}
                        onBlur={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}
                        onMouseDown={(e) => e.stopPropagation()}
                        style={{ minHeight: '200px', position: 'relative', zIndex: 1 }}
                      >
                        <RichEditor
                          value={newSubsectionImagesText}
                          onChange={setNewSubsectionImagesText}
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">Images</label>
                      <input
                      type="file"
                      multiple
                      accept="image/*"
                      onChange={(e) => {
                        const files = Array.from(e.target.files || []);
                        // Add new files with empty captions
                        const newImages = files.map(file => ({ file, caption: '' }));
                        setNewSubsectionImages(prev => [...prev, ...newImages]);
                        // Reset the input so the same file can be selected again if needed
                        e.target.value = '';
                      }}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    {newSubsectionImages.length > 0 && (
                      <div className="mt-4 space-y-4">
                        <div className="text-sm font-medium text-gray-700">
                          {newSubsectionImages.length} image(s) selected:
                        </div>
                        {newSubsectionImages.map((imageData, idx) => (
                          <div key={idx} className="border border-gray-300 rounded-lg p-4 bg-gray-50">
                            <div className="flex items-start gap-4">
                              <div className="flex-shrink-0">
                                <img
                                  src={URL.createObjectURL(imageData.file)}
                                  alt={`Preview ${idx + 1}`}
                                  className="w-24 h-24 object-cover rounded border border-gray-300"
                                />
                              </div>
                              <div className="flex-1">
                                <div className="text-sm font-medium text-gray-700 mb-2">
                                  {imageData.file.name}
                                </div>
                                <label className="block text-xs text-gray-600 mb-1">
                                  Caption (optional):
                                </label>
                                <input
                                  type="text"
                                  value={imageData.caption || ''}
                                  onChange={(e) => {
                                    const updated = [...newSubsectionImages];
                                    updated[idx] = { ...updated[idx], caption: e.target.value };
                                    setNewSubsectionImages(updated);
                                  }}
                                  placeholder="Enter caption for this image..."
                                  className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setNewSubsectionImages(prev => prev.filter((_, i) => i !== idx));
                                }}
                                className="text-red-600 hover:text-red-800 text-sm font-medium"
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    </div>
                  </div>
                )}

                {newSubsectionType === 'pdf' && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">PDF File</label>
                    <input
                      type="file"
                      accept=".pdf"
                      onChange={(e) => {
                        const file = e.target.files?.[0] || null;
                        setNewSubsectionPdf(file);
                      }}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    {newSubsectionPdf && (
                      <div className="mt-2 text-sm text-gray-600">
                        Selected: {newSubsectionPdf.name}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
            
            {/* Form Screen Footer */}
            <div 
              className="pr-6 py-4 border-t border-gray-200 flex gap-3"
              style={{
                paddingLeft: '20px'
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setShowSubsectionTypeModal(false);
                  setPendingSectionId(null);
                  setModalScreen('select');
                  setSelectedTypeForForm(null);
                  setNewSubsectionTitle('');
                  setNewSubsectionContent('');
                  setNewSubsectionImages([]);
                  setNewSubsectionImagesText('');
                  setNewSubsectionPdf(null);
                  setEditingSubsection(null);
                }}
                className="flex-1 px-4 py-2.5 bg-gray-200 hover:bg-gray-300 text-gray-700 rounded-lg transition-all duration-200 font-semibold hover:shadow-md"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveSubsectionForm}
                disabled={saving}
                className="flex-1 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-all duration-200 font-semibold hover:shadow-md disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {saving ? 'Saving...' : 'Save Subsection'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  ) : null;

  const categoryAnalysisModalElement =
    categoryAnalysisModal.isOpen && categoryAnalysisModal.subsection ? (
      <div
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.5)',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          zIndex: 10000,
          padding: '20px',
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            closeCategoryAnalysisModal();
          }
        }}
      >
        <div
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '10px',
            width: '100%',
            maxWidth: '900px',
            maxHeight: '90vh',
            overflowY: 'auto',
            padding: '24px',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '16px',
              borderBottom: '1px solid #e0e0e0',
              paddingBottom: '12px',
            }}
          >
            <div>
              <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 600 }}>
                {categoryAnalysisModal.categoryName || 'Device Category'} Analysis
              </h2>
              <p style={{ margin: '4px 0 0', color: '#666666', fontSize: '14px' }}>
                Generate and edit AI summaries to appear before and after the tables.
              </p>
            </div>
            <button
              onClick={closeCategoryAnalysisModal}
              style={{
                background: 'none',
                border: 'none',
                fontSize: '28px',
                cursor: 'pointer',
                color: '#666666',
              }}
              aria-label="Close analysis modal"
            >
              ×
            </button>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              marginBottom: '16px',
              gap: '12px',
            }}
          >
            <button
              onClick={refreshCategoryAnalysis}
              disabled={categoryAnalysisLoading}
              style={{
                padding: '8px 16px',
                backgroundColor: '#228B22',
                color: '#ffffff',
                border: 'none',
                borderRadius: '4px',
                cursor: categoryAnalysisLoading ? 'not-allowed' : 'pointer',
              }}
            >
              {categoryAnalysisLoading ? 'Analyzing…' : 'Refresh Analysis'}
            </button>
          </div>

          {categoryAnalysisError && (
            <div
              style={{
                padding: '12px',
                border: '1px solid #f5c2c7',
                backgroundColor: '#f8d7da',
                color: '#842029',
                borderRadius: '6px',
                marginBottom: '16px',
              }}
            >
              {categoryAnalysisError}
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div>
              <label style={{ display: 'block', fontWeight: 600, marginBottom: '8px' }}>Intro Paragraph</label>
              <textarea
                value={categoryAnalysisForm.intro}
                onChange={(e) => handleCategoryAnalysisChange('intro', e.target.value)}
                rows={4}
                style={{
                  width: '100%',
                  border: '1px solid #d1d5db',
                  borderRadius: '6px',
                  padding: '10px',
                  fontSize: '14px',
                  lineHeight: '1.6',
                  resize: 'vertical',
                }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontWeight: 600, marginBottom: '8px' }}>Conclusion Paragraph</label>
              <textarea
                value={categoryAnalysisForm.outro}
                onChange={(e) => handleCategoryAnalysisChange('outro', e.target.value)}
                rows={4}
                style={{
                  width: '100%',
                  border: '1px solid #d1d5db',
                  borderRadius: '6px',
                  padding: '10px',
                  fontSize: '14px',
                  lineHeight: '1.6',
                  resize: 'vertical',
                }}
              />
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: '12px',
              marginTop: '20px',
            }}
          >
            <button
              onClick={resetCategoryAnalysisForm}
              disabled={!categoryAnalysisHasChanges || categoryAnalysisSaving}
              style={{
                padding: '8px 16px',
                backgroundColor: '#e5e7eb',
                color: '#111827',
                border: 'none',
                borderRadius: '4px',
                cursor: !categoryAnalysisHasChanges || categoryAnalysisSaving ? 'not-allowed' : 'pointer',
              }}
            >
              Reset
            </button>
            <button
              onClick={saveCategoryAnalysis}
              disabled={!categoryAnalysisHasChanges || categoryAnalysisSaving}
              style={{
                padding: '8px 16px',
                backgroundColor: '#2563eb',
                color: '#ffffff',
                border: 'none',
                borderRadius: '4px',
                cursor: !categoryAnalysisHasChanges || categoryAnalysisSaving ? 'not-allowed' : 'pointer',
              }}
            >
              {categoryAnalysisSaving ? 'Saving…' : 'Save Analysis'}
            </button>
          </div>

          <div style={{ marginTop: '32px' }}>
            <h3 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '12px' }}>Current Data Preview</h3>
            {categoryAnalysisModal.categoryId ? (
              renderDeviceCategoryTable({
                categoryId: categoryAnalysisModal.categoryId,
                categoryName: categoryAnalysisModal.categoryName,
                subsection: categoryAnalysisModal.subsection,
                showAnalysisText: false,
              })
            ) : (
              <div style={{ padding: '12px', border: '1px solid #e5e7eb', borderRadius: '6px' }}>
                Device data unavailable for this category.
              </div>
            )}
          </div>
        </div>
      </div>
    ) : null;

  // Add to Context Modal
  const addToContextModalElement = isAddToContextModalOpen ? (
    <div 
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 10002,
        padding: '20px'
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setIsAddToContextModalOpen(false);
        }
      }}
    >
      <div 
        className="bg-white rounded-lg shadow-2xl flex flex-col" 
        onClick={(e) => e.stopPropagation()}
        style={{
          maxHeight: '90vh',
          width: '100%',
          maxWidth: '600px',
          margin: '0 auto'
        }}
      >
        {/* Modal Header */}
        <div 
          className="pr-6 py-4 border-b border-gray-200"
          style={{
            paddingLeft: '20px'
          }}
        >
          <h3 className="text-2xl font-semibold text-gray-800">Add to Context</h3>
        </div>
        
        {/* Modal Body */}
        <div 
          className="pr-6 py-4 overflow-y-auto"
          style={{
            flex: '1 1 auto',
            maxHeight: 'calc(90vh - 140px)',
            paddingLeft: '20px'
          }}
        >
          <p style={{ color: '#6b7280', fontSize: '14px', marginBottom: '20px' }}>
            Select the information you want to add to the conversation context:
          </p>
          
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {/* Abbreviations checkbox */}
            {abbreviations && abbreviations.length > 0 && (
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={contextOptions.abbreviations}
                  onChange={(e) => setContextOptions(prev => ({ ...prev, abbreviations: e.target.checked }))}
                  style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                />
                <span style={{ fontSize: '14px', color: '#374151' }}>Abbreviations</span>
              </label>
            )}
            
            {/* Tariffs checkbox */}
            {(tariffs || (report && report.tariffs)) && (
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={contextOptions.tariffs}
                  onChange={(e) => setContextOptions(prev => ({ ...prev, tariffs: e.target.checked }))}
                  style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                />
                <span style={{ fontSize: '14px', color: '#374151' }}>Tariffs</span>
              </label>
            )}
            
            {/* Summary checkbox */}
            {summary && (
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={contextOptions.summary}
                  onChange={(e) => setContextOptions(prev => ({ ...prev, summary: e.target.checked }))}
                  style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                />
                <span style={{ fontSize: '14px', color: '#374151' }}>Summary</span>
              </label>
            )}
            
            {/* Introduction checkbox */}
            {introduction && (
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={contextOptions.introduction}
                  onChange={(e) => setContextOptions(prev => ({ ...prev, introduction: e.target.checked }))}
                  style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                />
                <span style={{ fontSize: '14px', color: '#374151' }}>Introduction</span>
              </label>
            )}
            
            {/* Energy Bills checkbox */}
            {bills && bills.length > 0 && (
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={contextOptions.energyBills}
                  onChange={(e) => setContextOptions(prev => ({ ...prev, energyBills: e.target.checked }))}
                  style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                />
                <span style={{ fontSize: '14px', color: '#374151' }}>Energy Bills</span>
              </label>
            )}
            
            {/* Device Categories section */}
            {deviceCategories && deviceCategories.length > 0 && (
              <>
                <hr style={{ margin: '20px 0', border: 'none', borderTop: '1px solid #e5e7eb' }} />
                <h4 style={{ fontSize: '16px', fontWeight: 600, color: '#374151', marginBottom: '12px' }}>
                  Add electrical devices
                </h4>
                {deviceCategories.map(category => (
                    <label key={category.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={contextOptions.deviceCategories.includes(category.id)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setContextOptions(prev => ({
                              ...prev,
                              deviceCategories: [...prev.deviceCategories, category.id]
                            }));
                          } else {
                            setContextOptions(prev => ({
                              ...prev,
                              deviceCategories: prev.deviceCategories.filter(id => id !== category.id)
                            }));
                          }
                        }}
                        style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                      />
                      <span style={{ fontSize: '14px', color: '#374151' }}>{category.name}</span>
                    </label>
                  ))}
              </>
            )}
          </div>
        </div>
        
        {/* Modal Footer */}
        <div 
          className="pr-6 py-4 border-t border-gray-200"
          style={{
            paddingLeft: '20px'
          }}
        >
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              onClick={() => setIsAddToContextModalOpen(false)}
              className="flex-1 px-4 py-2.5 bg-gray-200 hover:bg-gray-300 text-gray-700 rounded-lg transition-all duration-200 font-semibold hover:shadow-md"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => setIsAddToContextModalOpen(false)}
              className="flex-1 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-all duration-200 font-semibold hover:shadow-md"
            >
              Apply
            </button>
          </div>
        </div>
      </div>
    </div>
  ) : null;

  return (
    <>
      {/* Subsection Type Selection Modal */}
      {typeof document !== 'undefined' && modalElement ? createPortal(modalElement, document.body) : null}
      {typeof document !== 'undefined' && categoryAnalysisModalElement
        ? createPortal(categoryAnalysisModalElement, document.body)
        : null}
      {typeof document !== 'undefined' && addToContextModalElement
        ? createPortal(addToContextModalElement, document.body)
        : null}
      
      {/* Fixed Chat Button - Only visible when drawer is closed */}
      {!isDrawerOpen && (
        <button
          onClick={() => setIsDrawerOpen(true)}
          style={{
            position: 'fixed',
            top: '100px',
            right: '-17px',
            backgroundColor: 'rgb(37, 99, 235)',
            color: 'white',
            border: 'none',
            padding: '10px 14px',
            cursor: 'pointer',
            zIndex: 1000,
            fontSize: '14px',
            fontWeight: 'bold',
            letterSpacing: '2px',
            borderRadius: '8px 8px 0px 0px',
            boxShadow: 'rgba(0, 0, 0, 0.2) 0px 2px 8px',
            transition: '0.3s',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transformOrigin: 'top center',
            transform: 'rotate(-90deg)'
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = '#1d4ed8';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = 'rgb(37, 99, 235)';
          }}
        >
          <span>
            CHAT WITH AI
          </span>
        </button>
      )}
      
      <div className="mx-auto flex gap-3" style={{ width: '100%', display: 'flex', position: 'relative' }}>
        {/* Document Editor - Left Side (50%) */}
        <div style={{ width: '50%', flexShrink: 0 }}>
          <PageTitle title={doc ? `Document Builder - ${doc.title}` : "Document Builder"} />
          {/* Document Header */}
          <div className="mb-6 pb-4 border-b">
          <div className="flex items-center gap-3 mb-2">
            <h1 className="text-3xl font-bold">{doc?.title || 'Document Builder'}</h1>
            {reportId && (
              <Link
                to={report && report.property_id 
                  ? `/add-report/${report.property_id}/${reportId}` 
                  : `/add-report/${reportId}`}
                className="px-3 py-1.5 bg-blue-600 text-white rounded hover:bg-blue-700 text-sm font-medium whitespace-nowrap"
                style={{ display: 'inline-block', flexShrink: 0 }}
              >
                Edit Report Info
              </Link>
            )}
          </div>
          <div>
          <div style={{ marginBottom: '10px' }}>
            <button
              onClick={handlePrintPDF}
              className="px-3 py-1.5 bg-primary-500 text-white rounded hover:bg-primary-600 font-medium text-sm"
            >
              Convert to PDF
            </button>
          </div>
          </div>
          <div className="text-sm text-gray-600">
            Document #{doc.id} • Report #{doc.report_id} • {doc.status}
          </div>
          </div>

          {/* Sections List */}
          <div className="space-y-6">
        {sections.map((section, index) => (
          <div key={section.id} className="border rounded-lg p-4 bg-white shadow-sm">
            {/* Section Header */}
            <div className="flex items-center justify-between mb-4 pb-3 border-b">
              <div className="flex items-center gap-3">
                <h2 className="text-xl font-semibold">
                  <span className="text-gray-500 font-normal mr-2">{index + 1}.</span>
                  {section.title}
                </h2>
                {section.section_type === 'fixed' && (
                  <span className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded">Fixed</span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => moveSection(section.id, -1)}
                  disabled={saving || sections.indexOf(section) === 0}
                  className="px-2 py-1 bg-gray-200 rounded hover:bg-gray-300 disabled:opacity-50"
                  title="Move up"
                >
                  ↑
                </button>
                <button
                  onClick={() => moveSection(section.id, 1)}
                  disabled={saving || sections.indexOf(section) === sections.length - 1}
                  className="px-2 py-1 bg-gray-200 rounded hover:bg-gray-300 disabled:opacity-50"
                  title="Move down"
                >
                  ↓
                </button>
                <button
                  onClick={() => editSection(section)}
                  className="px-3 py-1 bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
                  disabled={saving}
                >
                  Edit
                </button>
                <button
                  onClick={() => removeSection(section)}
                  className="px-3 py-1 bg-red-600 text-white rounded hover:bg-red-700"
                  disabled={saving}
                  title="Delete section"
                >
                  Delete
                </button>
              </div>
            </div>

            {/* Subsections in Section */}
            <div className="space-y-3 mb-4">
              {section.subsections && section.subsections.length > 0 ? (
                section.subsections.map((subsection, subsectionIndex) => {
                  const isFixed = subsection.slug && ['summary', 'introduction', 'abbreviations', 'tariffs', 'bills'].includes(subsection.slug);
                  // Skip first section (index 0) - section numbering starts from second section as 1
                  const sectionNumber = index === 0 ? null : index;
                  // First section subsections: no numbering, just title
                  // Other sections: sectionNumber.1, sectionNumber.2...
                  const subsectionNumber = index === 0 
                    ? null 
                    : `${sectionNumber}.${subsectionIndex + 1}`;
                  const getEditLink = () => {
                    if (!isFixed || !reportId) return null;
                    switch (subsection.slug) {
                      case 'summary':
                        return `/add-summary-report/${reportId}`;
                      case 'introduction':
                        return `/add-introduction-report/${reportId}`;
                      case 'abbreviations':
                        return `/add-abbreviations-report/${reportId}`;
                      case 'tariffs':
                        return reportId ? `/tariffs?report_id=${reportId}` : `/tariffs`;
                      case 'bills':
                        return report?.property_id ? `/properties/view/${report.property_id}/ebills` : null;
                      default:
                        return null;
                    }
                  };
                  
                  return (
                    <div key={subsection.id} className={`border rounded p-3 ${isFixed ? 'bg-blue-50' : 'bg-gray-50'} relative`}>
                      {/* Delete button in top right corner */}
                    
                      <div className="flex items-center justify-between mb-2 pr-16">
                        <div className="flex items-center gap-2">
                          <span className="font-medium">
                            {subsectionNumber !== null && (
                              <span className="text-gray-500 font-normal mr-2">{sectionNumber !== null ? `${sectionNumber}.` : ''}{subsectionNumber}.</span>
                            )}
                            {(() => {
                              const editLink = isFixed ? getEditLink() : null;
                              return editLink ? (
                                <Link
                                  to={editLink}
                                  className="text-blue-600 hover:text-blue-800 underline"
                                >
                                  {subsection.title || `Subsection #${subsection.id}`}
                                </Link>
                              ) : (
                                subsection.title || `Subsection #${subsection.id}`
                              );
                            })()}
                          </span>

                          <span className="text-xs bg-gray-200 px-2 py-1 rounded">
                            {subsection.subsection_type}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => moveSubsection(subsection.id, section.id, -1)}
                            disabled={saving || section.subsections!.indexOf(subsection) === 0}
                          className="px-2 py-1 bg-gray-200 rounded hover:bg-gray-300 disabled:opacity-50 text-sm"
                          title="Move up"
                        >
                          ↑
                        </button>
                        <button
                          onClick={() => moveSubsection(subsection.id, section.id, 1)}
                          disabled={saving || section.subsections!.indexOf(subsection) === section.subsections!.length - 1}
                          className="px-2 py-1 bg-gray-200 rounded hover:bg-gray-300 disabled:opacity-50 text-sm"
                            title="Move down"
                          >
                            ↓
                          </button>
                          {sections.length > 1 && (
                            <select
                              value={section.id}
                              onChange={(e) => {
                                const targetSectionId = Number(e.target.value);
                                if (targetSectionId !== section.id) {
                                  moveSubsectionToSection(subsection.id, section.id, targetSectionId);
                                }
                              }}
                              className="text-xs px-2 py-1 border rounded"
                              disabled={saving}
                            >
                              {sections.map((s) => (
                                <option key={s.id} value={s.id}>
                                  Move to {s.title}
                                </option>
                              ))}
                            </select>
                          )}
                          {!isFixed && (
                            <button
                              onClick={() => editSubsection(subsection)}
                              className="px-2 py-1 bg-blue-600 text-white rounded hover:bg-blue-700 text-sm transition-colors"
                              disabled={saving}
                              title="Edit subsection"
                            >
                              Edit
                            </button>
                          )}
                          {isFixed && (() => {
                            const editLink = getEditLink();
                            return editLink ? (
                              <Link
                                to={editLink}
                                className="px-2 py-1 bg-blue-600 text-white rounded hover:bg-blue-700 text-sm"
                              >
                                Edit
                              </Link>
                            ) : null;
                          })()}
                                               <button
                        onClick={() => removeSubsection(subsection)}
                        className="px-2 py-1 bg-red-600 text-white rounded hover:bg-red-700 text-sm z-10"
                        disabled={saving}
                        title="Delete subsection"
                      >
                        ×
                      </button>
                        </div>
   
                      </div>
                    </div>
                  );
                })
              ) : (
                <p className="text-gray-500 text-sm italic">No subsections yet</p>
              )}
            </div>

            {/* Add Subsection to this Section */}
            <div className="border-t pt-3">
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  console.log('Button clicked for section:', section.id);
                  handleAddSubsectionClick(section.id);
                }}
                className="text-sm px-3 py-1 bg-green-600 text-white rounded hover:bg-green-700 transition-colors"
                disabled={saving}
              >
                + Add Subsection
              </button>
            </div>
          </div>
        ))}
          </div>

        {/* Add New Section */}
        <div className="mt-6 border rounded-lg p-4 bg-gray-50">
        <h3 className="font-semibold mb-3">Add New Section</h3>
        <div className="flex gap-2">
          <input
            type="text"
            placeholder="Section title"
            value={newSectionTitle}
            onChange={(e) => setNewSectionTitle(e.target.value)}
            className="flex-1 border p-2 rounded"
            onKeyPress={(e) => e.key === 'Enter' && addNewSection()}
          />
          <button
            onClick={addNewSection}
            disabled={saving || !newSectionTitle.trim()}
            className="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700 disabled:opacity-50"
          >
            Add Section
          </button>
        </div>
        </div>

          {/* Add Subsection Form (shown when newSubsectionSectionId is set) */}
          {newSubsectionSectionId && (
            <div className="mt-6 border rounded-lg p-4 bg-blue-50">
              <div className="flex justify-between items-center mb-3">
                <h3 className="font-semibold">Add Subsection to "{sections.find(s => s.id === newSubsectionSectionId)?.title}"</h3>
                <button
                  onClick={() => {
                    setNewSubsectionSectionId(null);
                    setNewSubsectionTitle('');
                    setNewSubsectionContent('');
                    setNewSubsectionImages([]);
                    setNewSubsectionPdf(null);
                  }}
                  className="text-gray-600 hover:text-gray-800"
                >
                  ✕
                </button>
              </div>
              <div className="space-y-3">
                <div className="text-sm text-gray-600 mb-2">
              Type: <strong>{newSubsectionType === 'text' ? 'Text' : newSubsectionType === 'images' ? 'Images' : 'PDF'}</strong>
            </div>
            <input
              type="text"
              placeholder="Subsection title (optional)"
              value={newSubsectionTitle}
              onChange={(e) => setNewSubsectionTitle(e.target.value)}
              className="w-full border p-2 rounded"
            />

            {newSubsectionType === 'text' && (
              <RichEditor
                value={newSubsectionContent}
                onChange={setNewSubsectionContent}
                // Images in text subsections are embedded in content_html, not stored separately
                onImagesSelected={() => {}}
              />
            )}

            {newSubsectionType === 'images' && (
              <div>
                <div className="mb-4">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Text before images (optional)
                  </label>
                  <div
                    onFocus={(e) => e.stopPropagation()}
                    onBlur={(e) => e.stopPropagation()}
                    onClick={(e) => e.stopPropagation()}
                    onMouseDown={(e) => e.stopPropagation()}
                    style={{ minHeight: '200px', position: 'relative', zIndex: 1 }}
                  >
                    <RichEditor
                      value={newSubsectionImagesText}
                      onChange={setNewSubsectionImagesText}
                      onImagesSelected={() => {}}
                    />
                  </div>
                </div>
                <div className="mb-4">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Upload Images
                  </label>
                  <input
                    type="file"
                    multiple
                    accept="image/*"
                    onChange={(e) => {
                      const files = Array.from(e.target.files || []);
                      // Add new files with empty captions
                      const newImages = files.map(file => ({ file, caption: '' }));
                      setNewSubsectionImages(prev => [...prev, ...newImages]);
                      // Reset the input so the same file can be selected again if needed
                      e.target.value = '';
                    }}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                {newSubsectionImages.length > 0 && (
                  <div className="mt-4 space-y-4">
                    <div className="text-sm font-medium text-gray-700">
                      {newSubsectionImages.length} image(s) selected:
                    </div>
                    {newSubsectionImages.map((imageData, idx) => (
                      <div key={idx} className="border border-gray-300 rounded-lg p-4 bg-gray-50">
                        <div className="flex items-start gap-4">
                          <div className="flex-shrink-0">
                            <img
                              src={URL.createObjectURL(imageData.file)}
                              alt={`Preview ${idx + 1}`}
                              className="w-24 h-24 object-cover rounded border border-gray-300"
                            />
                          </div>
                          <div className="flex-1">
                            <div className="text-sm font-medium text-gray-700 mb-2">
                              {imageData.file.name}
                            </div>
                            <label className="block text-xs text-gray-600 mb-1">
                              Caption (optional):
                            </label>
                            <input
                              type="text"
                              value={imageData.caption || ''}
                              onChange={(e) => {
                                const updated = [...newSubsectionImages];
                                updated[idx] = { ...updated[idx], caption: e.target.value };
                                setNewSubsectionImages(updated);
                              }}
                              placeholder="Enter caption for this image..."
                              className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setNewSubsectionImages(prev => prev.filter((_, i) => i !== idx));
                            }}
                            className="text-red-600 hover:text-red-800 text-sm font-medium"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {newSubsectionType === 'pdf' && (
              <div>
                <input
                  type="file"
                  accept=".pdf"
                  onChange={(e) => setNewSubsectionPdf(e.target.files?.[0] || null)}
                  className="w-full border p-2 rounded"
                />
                {newSubsectionPdf && (
                  <div className="text-sm text-gray-600 mt-2">
                    Selected: {newSubsectionPdf.name}
                  </div>
                )}
              </div>
            )}

                <div className="flex gap-2">
                  <button
                    onClick={addNewSubsection}
                    disabled={saving || (newSubsectionType === 'text' && !newSubsectionContent.trim()) || 
                             (newSubsectionType === 'images' && newSubsectionImages.length === 0) ||
                             (newSubsectionType === 'pdf' && !newSubsectionPdf)}
                    className="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700 disabled:opacity-50"
                  >
                    {saving ? "Adding…" : "Add Subsection"}
                  </button>
                  <button
                    onClick={() => {
                      setNewSubsectionSectionId(null);
                      setNewSubsectionTitle('');
                      setNewSubsectionContent('');
                      setNewSubsectionImages([]);
                      setNewSubsectionImagesText('');
                      setNewSubsectionPdf(null);
                    }}
                    className="px-4 py-2 bg-gray-200 rounded hover:bg-gray-300"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
        
        {/* Document Viewer - Right Side */}
        <div style={{ 
          width: '45%', 
          flexShrink: 0, 
          marginTop: '135px', 
          marginLeft: '20px', 
          display: 'flex', 
          flexDirection: 'column'
        }}>
          <div ref={viewerRef} style={{ height: '100vh', overflowY: 'auto', border: '1px solid #e5e7eb', borderRadius: '0.5rem', padding: '16px' }} id="document-viewer">
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* Cover Page */}
            {report && (
              <div style={{ 
                textAlign: 'center',
                pageBreakAfter: 'always',
                breakAfter: 'page',
                marginBottom: '200px'
              }}>
                {report.cover_image ? (
                  <img 
                    style={{ 
                      display: 'block', 
                      margin: 'auto' 
                    }} 
                    src={report.cover_image}
                    alt="Report Logo"
                    onError={(e) => {
                      console.error('Image failed to load:', report.cover_image);
                      console.error('Full URL:', report.cover_image.startsWith('http') 
                        ? report.cover_image 
                        : `${getApiBaseUrl()}/storage/${report.cover_image}`);
                      // Fallback to default image on error
                      e.currentTarget.src = "data:image/jpeg;base64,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";
                    }}
                  />
                ) : (
                  <img 
                    style={{ 
                      display: 'block', 
                      width: '15%', 
                      margin: 'auto' 
                    }} 
                    src="data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAIBAQIBAQICAgICAgICAwUDAwMDAwYEBAMFBwYHBwcGBwcICQsJCAgKCAcHCg0KCgsMDAwMBwkODw0MDgsMDAz/2wBDAQICAgMDAwYDAwYMCAcIDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAz/wAARCAC3AKADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD9/KKKKACiiigAoorL0Xxto/iW/wBQtdN1TT9QutKlEN7DbXCSvaOeQsgU5U9eD6H0NRKpGLUZNXe3n6Bc1KK4f4h/tHeDfhbrTabrWtQ2+orb/afsqRPNMyk4VQEU/O38KfeYBiBhSR4X8RP2ufFPjyO6stJ0+Pwvot1GYvPllLasVyPmG07ISy5XqzLkkMGxj57NuKsuwF4TnzTV/djq7ro7aR/7esctbGUqejevZbnvvh348+E/FfxC1DwtY61aT65pjFZbYEjeR94I3SQpghgpJUgg4xW34u8caP4A0k3+uapY6TZ7gnnXUyxIWPQAk8n2FfAut6FZ3cFv5IaxuLHabO4tyY5LRl5UoQQRg4PGOnY80eLPtnxE1lrjWLi+8QapeYgjec+bMSzALHCo4TLEYWMAEnoSa+DXiVioUpRnQTnf3Wm+Wz6Nau620+LfTY83+1pJNOOvQ/QyGZZ4lkjZXRwGVlOQwPQg0RyrL90hlIyCDnNfHviL4zzfBr4Laf8AD3Q9cudQ1S1iaPU9TSXctpuJJtbd/wDYzs3jG0L8uCfk574KfFvxH+zB8PLppGW60nxBazyeHbCf5vJnUj/SSMgpbsxxgf6wgsuACze5LxEw1PEQo1abso3qSTuqctPd031fK2utkk76dLzOCkotdNX2fb9PU+5aK+Yfgz/wUXs9Zv4dO8cadDotxNKI49RtCzWeTnHmKxLRqOBuyw5JO0Amus/a0/a0j+CunWOn6E1pfeIb4x3IVx5kNvbZyWfBGTIAVUAjgs2RgZ9mnxtk88BPMYVk4Q3X2k3suV63fTv00NlmFB03VUtF9/3HuVFfnl4A/bL8beDPiXc69dahcatZ39zJPeaVLMVtpAwA2x5DeVtAUKRnG3Bzk5+1/gj8e/D/AMevDn27Rbn9/CALuymwtzZsezrnoecMMqcHB4IGHDPHGXZ1J0qL5Kiv7st2l1XR+a3XVW1JwmZUsQ+WOj7M7aiiivsjvCiiigAooooAKr6nqdvo2nT3d1PDa2trG0s00rhI4kUZZmJ4AA5JPSrFfKf7RnxPk+Nnjq68NWsrf8Ib4cuBHqDI2F1m8XkxE9TDEcZHRnHcBWHh59nVPLcP7RrmnLSMdrvzfRLdvttdtJ8+KxCow5t30Q34s/tEax8czPZ+H7i70HwWSUa9jzFfa2AcHYesMJ9fvsPQEqOR0GL/AIV95M3h2b/hH7y1RkgntUXIB6q6sCsinAyrg5IB4IBFu4kzgDCooACgYCgcVmXN0HG5q/GcZjK1at9axE3Kp32t5R/lS6W16tt6nhSlOT55vX8vTsVUh+xiR5JLi6urmQzXFzO/mT3Mh6u7HksenoBgAAACqd5cgA/nUl3c56n8Ky7ibdjnFeHVqpHNJpbEc9183Xjt7VnnVptPu/OhlkhkCsqspwwyCDg9uCRkc8mlvJlzweB3rMvbs8nr6A14tbENO6epjJ21LWg/ZF1yzk1KNZdJtJUlvoASHuYgcmBMEHdJgqDkbQWY8LR8V/iZd/FPxhPq13FDaqyJBa2kP+qs4EGEiTgcAZPQZJJwM4rBuJCoZRnLnczH+I/5A/Ss+6uM4x19DXl1cfUVB4dO0W035taK/kruy7tv0xlWajykd8/myoWEcm1wxRxuVsdiPQ9xRrOr3Wv6rcXl5MZri4ffI5AXPGAABgKoAACgAKAAAAAKqmTfKy856n3okfyxXkuo7W6bnNrawqxtI6xojSSOQqqqlmYngAAcknoAOtfef7Ff7OLfBPwc+parAq+JtcRWuQQC1jCOUgB9edz44LYHIQGvi3wj4xt/AGnSXtjHJJ4ouCVtbplXytIj5BkjGcm5bnDEARqQVy7fJ9Vfsd/tmS/EG+t/CviySJdZaPFjqOQi6gR/yzdeAJscgrw4B4BA3fp3hnUyrD5lGeMn+9krQ/li3pq/5mtuiTtfmdl6+UOhGreo/e6dvv7/ANb7fS1FFFf0ofWBRRRQAUUUUAB6V8d/EqCfSPjP4jsZtLsfD0MbrNa6daL+6uYmJ/03dgAtI24MEChWBDAt87e/fHL9oOz+FUI0+xjj1TxNdJut7LdhLdTkCa4YfcjyOB95yCFBwxX5f1XUprjVLjUNTvJtT1rVZA09y64aYgcKq9EjQHAUcKPUnn8z46zPDzcMNTlecHeVtlpaze93daJ/4vsnk5hWi7QW6eo+efd838PSs67nJb8OM066uCR0/Ksy7l525r8zxFfqzyqkhlzd7gR/k1m3t78uM8e3en3V2c8f/qrNvJ8ttGa8PEVrmEtNWRXNxuXP4Vm3chI28U+7ugi9m/rWdc3O0f55rwq1a7OeUht1cbQR296ozP5j+vfNE07OeefrUeAGz/F6150pXZy76jqMZoBzRmpAYzAHFeheCfDFv8L/AAxp/jzxBZx3klxOD4c0eYlV1GSNgWu5sYYW8fGAOZHK9E5ZfgB8LdL8ZXuqeIvE8jW3g3wjGtzqbLw92zE+VbR+rSMMHHOCBwXUjn/ix8T734t+NLnWryNLWMqsFnZx/wCq0+2TIjgQAY2qDzgDLFjgZxXtYfDrCYZY+tZzlf2cX5OzqNdk9Ip6OV3qotPojH2cfavf7K/X5dO79D7w/Zp/ag039o3TL0W+n3ul6lpQjN5BJ+8iXfu2lJQAGB2NwQrcdMc16hXx9+yL+0r4D+B+gp4Z1Jry1urpxd3uriLzLV7h1AMR25cLGoRN2ChZXbIUhm+utM1O31nToLy0mubW6jWWGaJw8cqMAVZWHBUgggjgg1/T3B2eLMMug61aNSsl7/LZWbvZNeml9m02tD6/A4j2tJc0k5dbE9FFFfWHaFFFFAH5j/8FL/2nl/4Jv8A7Qvh7SZ/BHxE+KE3xtuNS1HQtN8G2J1TVIWsUt2uw8Lyb3wlwrBlLDbGchAtVf2Uv2ir/wDaf8OaxrV18Mfir8N7yyuhbGy8caEdKuriPZvDwRlmLQrnBfjLZ+g4X/g46v7dP2/f2N4/+FuWfwTmhsfG0sniyaW1UaWhtNP2g/aWWICYq8I3EZLkDJ4r5d/bDmsfHH7Hvw/8Px/tDRfHq4uPjt4YjuPEuj31lDd6PFOskaW6vYSERMpjklSTIfdISPug1+U57w/gqddUKC5ed3v7zs5Sd7acnkk5Jr7jxcRh6cZ8seuvXr+H4n6RXyXCyiPyZFkboNvJ+lZt5aziTy1jk8zGdu05x61+Sfx70E/su+Af2sfhn8P/ALR4d+GOm/EjwVZXenNrNzb2ekaVqdrv1AG6PmS28E8q28UjjeRG+3DAlTj/ABc8ESeCv2Pvj34V8O654J0fwbD458HHR/D3gnxZe+IbfwTey3A+1mG9uIY/9ewhnAjdwjqy/KQQfmZcMqqlKNbSTik+XpL2erXNo17Raap2+JNq/L9VT15uq/G3+Z+uFzaXBVgIZCU+98p4+tZupW01sC0kMkaq20kqRg9cfWvzb+O/wN+BvwN/bIvPh3491CTwP8Nfhv8ADGXWfhraz+JbuzSx1CbUbme6vbWYzB5tQWYkRqWd2EaAI4jTb5v8Jfi637DH7Kv7Nfx+hhLW954C8R+BNWfYZBJceffajo0ZXB+/ewujMfup3wMV48+E/b0ozoVW3O3KnCyleM5pJ8z1tCzVnaTtd7mLwfNrF77ab6N/ofqxeeZbzbZFdH/usuCK8V+Cf7a3g/8AaJ+NvxK8B+H/AO0BrXwvvVsdSe5SNYb1vMelike32uWZI5ImRiwXlkxnPHB/BOaL/AIJ1/wDBLLTdY1RR/aXg7wnJr+oJdZ33OrXW658mVurMbu4SDcewX2r5P/ZMk8e/spfG79n3VvGHwp1rwLp+rwXXgDxD4mv9atr5vE11q1xJqNm0kUYDwMt5vJMhf5MKSpX5vJwfDlHEUcW1LmcG403dR5nC8m0m7u6SVlzNOaeyuc0cMpKfloul7a/l+Z+nwtJGYKYZNwG8AKenr9PeuA/ad+O+l/sq/AXxF8RdesNUv9F8NpA9xDp8aNcSiW5itl2B2VTh5lJyw4Bxk4B/PrxF4/0Gy+DvjHw7NrOmx+Ipv2spnj0trpRemIXsTeZ5Od/lja3z427gRndxXJ/tp6D4J8W/Az9rHxd401hYvjVpfxKm8P6NBca3JBeLo8d5Zi0tI7TzAstqbf7TIDsYHyA+f3YNdWX8DQliaSxM24OaTSg7tOUF/NpF8zvLXlts76Onl6ckpvS9tt9V/nufo98S/wBqTSPg1H8QL7xXoPjDQ9A+H76dF/bM+lMbHxFJegBE09wf35jlZIZCdqxyOAxAyR23h3XdW8S/HHVPA9t4P8Wi4sYLZ7bVZLArpeqzTMV+zW85OHmQj51wNoPNfmv/AMFDvB2keLvFH7aFxrFus66D4m+G97ayPO8aWjvZNbPIdrAYMNxMp3ZA354YKRs/tfaf4d8BWv7VWkeD4dPk8M2fwf8ACdhoklvdG8t4bFL2FYjDKWcyAxBVEhdsqWOSWDDfD8H4GtCilJp1FC+mi5o4d6Pm+L963rdPXSKir1HL6b5dbXt6K/L/AJn6w/FDxTHYeHNN8F6LI0mhaLK091dR52a3qDDEtyOBmNR+7i/2FDZO4Y4t7KaBS0kMiqvBJUjFfmn8XfB11+yb8Rfjlpvwvm17T59Y+AsHiy/b+07i5nudS/tIW9zqbSSOzi4Fs1w5kBBVmdhirn7MWn/BX4a/t9fCRfhL4isbjw7b/DTUtV1zydbkvrW0naFWkuJt7stvcukYaaMbNvloWRe/JjeGXiITxsarcVC8EqeijGmpKL998itaMX7zk7t63vNTC8y579NNOiV7b6eXc/R+z059YvoLOJ445LuRYEdztVCxCgk9gM1+qmg2FvpeiWdrZ7fslvCkUG05HlqoC4PfgCvx3i/aE8B3dvHLH4w8NyRzaDJ4pRhfRkPpMZIkvwc/8e6lTmT7oweeK/RX/gnPoWo237Pel61JrkOreH/FlvBrGgRQSiaGGymiEkcscgJ+WZWWQKPlUEH7zMK+k8I6lfD4ytQlQlaaTc7WUeW9k7pbtvZ3utrJtdmR80ako8r169rHv1FFFf0AfTBVPxH4hs/CegXuqahMttY6fA9zcSt92ONFLMx+gBq5XzP+3F8Zbe71/Tvh/bz43BdR1XB4YKd0EBPuR5rDrhE6hjXi5/nFPLMFLFT30UU+snol+r8k2YYmuqVNzf8TPnv9oD4deDf2tPFsniT4jeA/B3i+6d2OnQeItDtNVbR7ZsBYIvPjfy8qql9mNz5J7Y5LSv2Y/hd4P0b7BpPwz+HWkaeNQg1ZbWx8M2NtCL2AMILoIkQXz4w77Jcb03HaRk1393d7iNxzxnmtj4VfDW4+LPik2pnFjpllGbrUr5yAlnAM5Yk8bjggZ44JPCmv5/jisbiaqoUpylKTva71bd2+y1u3slq9EfNRlOcuVO7uYvw6/Zl8F+OE8Za94l8N+Hbfwnqyxr4wuTpUBk8UbI/LitJztzdMUYIBJu2I+BjcK801X4G/DGz0DUPD+g/DPwP4f8ABd5qR1OPw3baRAdOhm3KyymIqUaUFEO/GQVG3aFUD2H44/Fe18XyWmh6BEbHwfoOY9NtwCv2huQ1w+eS7ZYjd82GJPzM1eYXV2xcquWbgMccJ359z2FednGZKjFYPCzbUWnKV370lomuvLFaR2vu+iWeIrKK9nB7bvuz5+/a6/Zn+IXxk+Kuj+J/CXi7wHbx6bYNaw6b4v8ACMOtR6Rds5b+1LCc/vYLoDYuAQhMSscnAHnfj7/gmhfeJ/g58IfhEvjTT/8AhUHw+a0vNesJ9IEmoeI7uCWWV9sm4iCGYzOCuWKA9ZMYP1tPcALgZyveqcj7htXpXlU+KMfRhTpUpJKGq92N72aTvbdczs903fc5frlVW5Xt5L/Iy/HPhHRfinoF1pfiXRdH8R6TfOslxZapZR3lrOVcOpeKRWRsMAwyDggHqKb4x8FaL8RdM+w+ItI0rxBZ+el0LfU7OO8iEyHKS7ZAw3qckNjIJyDWnv2sFp/Q8jHQ9PXmvn41pxtyyas7qzej01XZ6L7jn5mcXqH7PXgDV/GF74hvPAvg281/UnilvNSn0S2ku7p4mV43eVkLsyMiMGJyDGhzlVweK/2d/h94+8TXmta94D8Fa7rGoWy2d1fajodrd3FzCuMRu8iMWUBVGCTwoHQAV2lFbRx2Ji041JKysveei00Wu2i08l2BSkndN/eczrvwd8IeJk8RLqXhTw1f/wDCYJDHr5uNMhkbXFhXbALolcz+UvCeZnZ/Diqa/s++AV0i60//AIQXwX9gvrGHS7m3Oh2piurOAgwW0i7MSQxlVKRtlVIBAFdlRUxxldKyqS6dX0tbr0srdrLsHPLucZ8QPhBZ+J9H1qbRWs/Cvi/UtFbRLTxRZ6bBLqOnQ7vMjjDMuZIElAcwFgjc/dJ3Dw79mX9gfWvh38VLLxN471T4e6lFoOgXXh/TdJ8LeEodFsbv7WU+13t5GmEknmSMIyKgjIbgADB+pKMYrsw2dYuhQnh6cvdmrPRN2tayk1dK2lk/zZUa04xcU9H/AFuR/BL9mfwx4v8Aip4b0fSfAvge4mktToMdtc6JbG1/sjJknsJF2f8AHiyCQvbj5GBI25Nfqj4O8I6X4C8K6boeh6bp+i6Jo1pFYafp9hbpbWthbxIEihiiQBY40RVVUUAKoAAAFfnF+z3ofiTxF8ZNEtvCd5Lp+ced5gvFG5bSEf6yRweGQLkFW4YkL1YV+l0I2xryW9Sepr9w8H5TngsROpzN861bunpstb3V3zdNVbW59FkN/ZybvuOooor9gPeCvGv2jP2PbH49+L9M1yPV5tCv7KIwTywW4la6QHKc7l2suXw3OQ2COBXstFefmeV4XMKDw2MhzQbTtqtU7p3TTXyZnWowqx5Kiuj5T+MP/BO+SPSNPvPBOrXk2tWiiO4TVbncL0E/6wOFwjAHBUDaygcAgluF+K3jax8G+El8B+GLpbqxgkEmt6og2/2xdDGQuD/qUIAAyckDqBuf1z9tD9o+Xw1HN4P0Oby764jH9p3KH5raNgCIl9HZTknsrDHLZX5/+C3wX1T46eMP7MsWNrp9rtfUL7blbOM9AOxkbB2r7EngV+HcTU8HRzGWW5BT/e1Eoy5Xp5xitldfG9rKzt71/n8VGnGq6WGXvPR/8D9TN8A/D66+I91ey/aU0vQ9Hj8/V9WlUtDp8WM4A/jlb+GMckkdBXOeMNes9SvfL022kstKtspZwSMGlC95JWH3pXxuZvXCjCKij0n9ov4taONKtvAfgpFt/B+gybpJY23f2vcDrKzdXUHJDH7zfN0CY8Xu7lmfjPp9K/P86eHwz+pYaSm18c1s5fyx/ux7/aeuyjby8Tywfs4avq/0XkvxGvJvTtTVARMDtVzUNE/sjSrSW6LLdagongh6GODtK3+//AO6gseGQte8E+EF8SSXd3eSzWeh6PGs+p3kahmiQnCRxg8NNIw2op4JyxwqMR4cMPUnUVJLV/hpe77JLVvZLV21OSMW5cqRn2dh5WnfbrhB5e8x26MMieQYySP7iZBPqSq85YrVYlpmdmZmY5Yk5JPrV3xFrzeI9Wa48iOzt1QQ2trGxaO0hXOyNSeTjJJY8uzMxyzE1b+HngO8+JPiyHS7OSOAOrzXFzLxDY26DdLPIeMIignqMnAHJFNUXUrRoULybaS8338r9Oy36jSvLljqZJVhGr7W2MxUN2JABIH0BH5j1oq/4t1O01bW2/s2GW30m1XyLGOUDzRCpOGkx/y0clnbsGcgYUKBQrOpFRm4xd0uvR+a8u3kJ6OwUUUVmIKRjgUtLDLHDcxvLCtxGpy0Z+7JjkKf9kng98Zo9QPe/wBmn4r6N+zBf6WupaXc6xrXjCIS3Ysv3lzpVsxQ2kYjx87y5aVkBDbWh4JwD9w28ongR1VlVgCAylWH1B5H0NfFf/BPv4YXHj34q6j401NpLiHR2fy5pP8AlvfTA7j6HZGzEjjBkQjpX2uq7RgdK/p7wyWIeVc87RpN2pxtrZbyb6uUrvbvZ2aS+wyjn9hd7dF+vz3Ciiiv0Y9QKp+IGvl0G9/s0Wral5D/2UXJYQ+btOzeVBO3djOATjOKuUVMo8yaA/Pmz/Z9+JOs/GFfD+sWN4up6tNJc3Op3A8222ZzJcCRflYDcPkyDllXC5r0j9pf4h6Z8A/AMfwv8Gs8UjRBtZuwR5zB1BZWYdZZRgseAqFVAAIC/V3ie/m0bw7f3trYy6ndWtu80NnEwWS7dVJWNS3ALHABPAzX5kfEG91yXxpqU3iSxutN1e+uZLue3uYHhdWkYscK/zbeeOvGOTX4FxXl9PhbCyhgpSlUxDac5auMNLxUkrXk93u100TPmcdTjgqbUG25dX0Xa/mZVzcDYSv0AFdP4A8I2sei3firXoWk8P6XKIILbO06zekbktVPaMD55WHKoMD5mBC/Bf4Q3fxk8WNZrcLp+k6dEbvV9Sk4j062XJZyTxuIBCg9cE9FYhvxl+Jlr45163ttHt207wn4diaz0SzP/LKHOXmcf8APWVhvcnnoCSVyfzHC4dUaH1/ELS9oRf2pLdtfyw69JO0dua3j04qMfaT26eb/wAl+encytOsdW+K/jdYlaO41bVpi7yERQoApLOx6RxRopJwNqImAMACtP4leMLGS2tfDPhySSTwxokjSJOyeW2sXRG2S9deoyPljU5KR4HBZhX0b8F/wBhya9+AWpLqV7daL4m8VQLkqo/0S3BDpbSKRkq5CtKoKn5VX+E7vk/WdKXRNavLMXVne/Y5ng+0Wshkgn2sV3xsQCyHGQcDIwa9XN8lx2VYOnVxMbPEK7betr35Gt03pKXfRaWd9q+Hq0KcXLefX9P1ZWKGU7QrMzHACjJJ9AO5r274j+GR+zN8CrfwzJsTxp48RbnWCDlrCwU/LbA9tz8MRwxWUZICmuo/Yr/2frWxs2+JnixVttH0mJ7zTVnX5SEBLXjD+6gB2epG4DhCfIfFeua3+1P8d5rizt2k1DxFdiGyt3Py2sC8IGIzhUjG5yO4c966KOWVMuy6OJmn9YxPu0o9VB6SlbvK/LHybfpUaLpUvaP456RXZdX89l6nH6XpV1rN95FpC00gjeZ8dI40BZ3YnhUVRkscADqahifegPrzXt37TS6D8DNAj+GnhX99dyCO48Tao3+vvXGGityf4UHEhQcD93ySXJ8Pj4wK+fzbLVgK/1RzUpx+O2yl/Kn15dm+91bS75q1H2UvZ7tb9vQkoozzQTivLMgzW38OPhnq3xg8ZWug6Jb+feXJ3M54jtoxw0sh/hRcjJ6kkAZYgG78EvhdcfGT4q6ToFv5ixXUu+7lQf6i2TmV/Y7eBnjcyjvX3l+z9+zbo37Pml6hBpslxeXGpTmSa7uNvmtGCfKi+UAYRT2AyxY8ZAH3XBvBNfOqqrVPdw6dpPq7JO0fW612Xroell+XzxD5npHq/8joPhB8MdP+D/AMPtO0DTV/cWMfzysMPcSHl5W/2mbJx0HAHAFdNQBgUV/UmHw9OhSjRorljFJJLZJbI+wjFRSjHZBRRRWxQUUUUAFZPi/wAB6L4/0w2et6XYara9o7qBZAh9VyPlPuMEVrUVnUpQqRcKiTT3T1T+QpRTVmeL/Ej9kCzvfg1deEPBV3D4Vs767+2XgaOS6+345ETyM+8ICF7tgIBjGQfJ/wBnb9hLXPDHxfW/8Y2ti+k6HtntfJnE0Woz5+TjhgiY3EOqknYMEbsfYFRXqSvZyiAxrNsPlmRSyBscEgEEjPoRXyuN4HyjEYuljJ07Ola0U7RsrtLl2sm72Vrve+pxVMvozmqjW33fcfPX7d37Rn/CvPCr+EtHuimu65CftMkZw1jatkE57PJgquOQAzcHbnw/9jD9mCP40+I5tW1iBm8L6O2x4ySq6hPjIiBGPlUEM+D3Ve5xxujeBPFXx6+PE+k3r3EviLVL2RtQuJ4mX7KqHbJIysAVVANqqcdEQYyBX2Z8W/HWi/sc/s/wWejxQrcQxfYtGtXOWnnOSZXx97BJkc8ZPHBYV+Y4W2f5lVz/ADdcuEw97Rl1trZrq9nJdW1HVHkU/wDaq0sRX0pw2X9fj9x5H+398fYbeJPh1orxxwwrHJq5iG1UAw0VsMcAAbXYDpiMdNwqp8E9MtP2Tf2e7r4japBHJ4o8SRCDRbWYcoj/ADRqe/zY81+fuKg4PXyr9n34ax/F/wCId9rHim9SLwz4fSTW/E2p3soSPyl3SN5shwB5hVyzHGEWQ5BArN8Pft0fDn/grN4g8Q2vgTV9d8N+Mvhfa3s194P8TWP2QnT4JxG9/DLHujG4mJWRn3KdoIQAM+ODqY/MnieJlC9RJxoRutEtHJJ2vyJu3eTdldG+HwuLxNOrmNOm5KGi7Rv1+X5nH3+o3Ws6nc3l9cSXV5eTNPPNIctLIx3Mx9ySTUbNimJNlN3Nevfsrfsr33x81kahf+dY+E7OTbPOPle9YdYYj/6E/wDD0GW6flmW5di8yxMcNhYuVSb/AOHbfRLqz52jTnWkoU9W/wCrsyPg1+yz4q+Omgalqmjw20NpYqVhku3MaX0w6xRnB5Azlj8oOBnrja+M/wCxT4w+Edl9uhjXxFpSoGln0+JjLbNgbg8XLbQc4dcjAydvSvuh5PD/AMI/BqtNNpfh7QdJjSISTSpbWtqmQqgsxCrliByeSe5NUvCnjS+8eXn2mzsZtP0OMlVlvomivLxh12wNhoVB4JlCyEqw8tRtdv3qj4R5Z9TVKtOXtrayT0v5ReluneyWqdz6aOQ0fZ2k3fv5+h5r+xL+zk3wZ8Gyatq0Hl+JddVTOjAFrGAcpDn+8fvPjvgc7Aa9zpAgWlr9JyfK6GW4OGCwytGCt5vu35t6s9ShRjRpqnDZBRRRXpGwUUUUAFFFFABRRRQAUUUUAV30yB75bkxRm4VDGspUb1QkEqD1wSqkjoSB6V4B+2j+yVrHxrvbXxB4fvTPqdjbi1OmXMu2GZNzNviY8I/zYIPDALyCvzfQ9FeTnWSYXNMJLBYte5LXR2d1s15rzuu6ZjiMPCtB057M/PH/AILL/s5v8Kf+CGvxV0bRbu6h1bT4tO1i/u7eRovtzx6jaPPuxjMflKyhTxhVzkg5/KX/AIJ9ftreDf2Kv+ChXjbxF4+m1DT/AAV8VPA11oV9eWdm15Lpr3Qt5Fn8pPncCS3dSFyf3ucccftt/wAF0tch8Pf8EjvjvPP9yTw21qv+/NNFEn/jzrX8w/7QFwtz4ysVHWHTYoj7YaTFfN5tQo4KdHDUI2hGLSXS21v+DufqHBeBpYjK6uDmvcba07Wif0HfsL/Dr4f/ALc7T+IPAvxK0fxt4H0S7FpqUthY32nXwm2q6wNDdQxtFuUglskgdOTkZv7XH/BxF8C/2Zri88FfDfXPD+s3Xh2L7NNqsNpLfaPYMu4eRaQwFPt8y4BwZ7W1IJBvVkUxn8Sf2ff2tfipZ/s26h+zV8NY7i3X4weLI31I6fKY9R8QmeGCzg0oOSqx27srGXn94HCMViEiy/uf/wAEkf8Ag358CfsHaRp/jD4g2+i/EL4vYSZLx4PO0vwywwdlhHIBmQED/SnUSHHyCJSytnwzk+EwUXHK6ai5fFJtv0ir3dl6nh1uFcrySU6lduV37kU1zNLrJ20Xy+/YzP8Agnprvxs/4KC/Ei0+JXifwz4h8GfDPTpVuNK1fxlMP+Ek8Tgl8/YrKBIrfS7NoXCGSACWVQivcXyM5X9IbKxj060jggjjhhhQRxxooVY1AwFAHAAHAA6CpVXFOr7qlTcFq7vufN4vEKtPmjFRXRLp/m/6VgooorQ5QooooAKKKKACiiigAooooAKKKKACiiigD4H/AODl/wAZReHP+CRnjjTGbbN4q1jRNJh5wcjU7e5YD1zHbuPpmv5tfibqH9peLnk/uxqn6sf61+53/B3B8Xo9F/Z/+DHgPdtuPEPiy48QnB+9Dp1m0TA+2/UYzz3Uelfgzq139t1SaT+8wx+Ar4TiGXNjUv5Y/mfsXA9Bwy3n/mk3+S/Q/Wr/AINRf2OPBHxe+Mnjf4t+IFuNR8UfC2a1tPD9mx22tjJeQ3CveMBzJLsV40B+VNzthn8to/3wVdoxX4W/8GfnjeOw+K/x68Nu377VNK0TU4VJ6LbzX0UhA/7eo/yFfulX0uSxisJFxXe/3nwvGMqjzWopvRWt6WT0+bYUUUV6x8uFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFeA/tof8ABUD4G/8ABP8AFtB8UPHdhousX8H2m00W2hlv9UuY8sBILaBXdI2ZWUSSBYyysN2Qce/V8P8A/BTr/gh98Of2/dP1LXtLtdJ8I/E6+le4n8SfZBNPqZNslukc7tuO1EhhVG2t5Sq/lqssiY4h1VBuik35ndl8cLKuo4xtQ6tb/8ADfJn4m/8FxP+Cl2h/wDBSz9rLR/Eng231y08F+FNATR9Oi1aFIJpp2mlluLjYrvtD7oUAJyRACQM4r4vU4FfsRpH/BoH43Y6Z9u+N3g+Lzoy2oeV4Zupvsj9li/0pPOU92byiM9DXefBz/g0N0u01cyfED4zXF5p6uQLbw14dSzuHUdCZ7ua5RSf7vkHH9454+NrZXjq9V1Jx1fmrH6vhuJMlweHjQo1PdirJWk3+SV+p+cv/BHf/go7a/8ABML9re68e6p4fv8AxRoWs+HrrQNQsbGZI7lVklgnjlj3kIWWS2RSGI+SSQjJAB/X34Wf8HX37OHjH7LD4k0H4oeCbh1X7RLd6RDfWkTHrta1nklZR6mJSf7vaotV/wCDUP8AZ/m0oRWPjX4uWlyikCaS70m4WQ+ro2n4/wC+Cn1rx74i/wDBozbSwzSeF/i7YsR/q4NV8MyxzN7G4gvPLX6/Zm+lehh6GZ4WHJBJr1/zseFj8dw7mNX2teUoy0V7Pp8mj9Hv2d/+CrH7Ov7Vt7a2fgT4weCdV1S+cR22lXV7/ZuqXDHslpdCKdvwQ19Bg1/N38W/+CEX7WH7EU1xq3hXw3oXxK8PofOu9P0+C18U2Nwo4UTaZe26m5k5422jGPJKuD81Uvgh/wAFeW/ZK1W18L+PPAHxi+COpWMp8z/hX/jG+0yG3HAwvhvXvtenq3HOzylzxsAOB3Uc0mvdxMOV/O36nlYjhelVXPltVVI9rpteuqf3Jn9KIOaK/KH9l7/gtnpvxwQW3g/46+L9QkztePxz8DJ/EF9EfRn8OXNtCG99mK+vfhl+0L8RfifbSf2N428K6y8TCNynwa8RaftfGdrC61BEjPIOHkHBFehTxcKnw/p/mfPYrKq+HfLV0fmpL80j6hzVHWfElloEtrHd3EcUt9KILaLOZLiTrtRR8zYUFjgfKqsxwASPOfDWg/EvxQBH4i8UpoyqQQ+iaBbWMrH0bz7nUVYewEZ/2j0rtPCXw10nwbeS3VrBJNqFwnly315cSXd5KmchDNKWfYDkhAQiknCjNdClc8+UUutzoKKKKokKKKKACiiigAooooAKKKKACiiigAooooAMVV1bRrXXbNre9tre7t3+9FPGsiN9VYEUUUb7gcxqP7PPgHWGU3ngnwfdFOnnaLbPj80rpdE8PWPhrTIbLTbO10+ztxtit7aJYooh1wqqAB+AoopKKWxUpyejZcA5ooopkhRRRQB//9k=" 
                    alt="Default Logo" 
                  />
                )}
                <h1 style={{ marginBottom: '200px', background: 'none' }}>
                  {report.report_title || 'Report Title'}
                </h1>
                <h2 style={{ marginBottom: '75px', background: 'none' }}>
                  <b style={{ display: 'block' }}>for:</b>{report.property?.property_name || 'Property Name'}
                </h2>
                <h2 style={{ marginBottom: '75px', background: 'none' }}>
                  <b style={{ display: 'block' }}>owner name:</b>{report.property?.property_name || 'Owner Name'}
                </h2>
                <div style={{ marginBottom: '200px', background: 'none' }}>
                  <b style={{ display: 'block' }}>Auditor name</b>{report.auditor_name || 'Auditor Name'}
                </div>
                <div style={{ marginBottom: '200px', background: 'none' }}>
                  {report.created_at ? new Date(report.created_at).toLocaleDateString('en-US', { year: 'numeric', month: '2-digit', day: '2-digit' }) : new Date().toLocaleDateString()}
                </div>
              </div>
            )}
            {(() => {
              // Calculate total subsections before current section to get correct page numbers
              let currentPageNumber = 0;
              return sections.map((section, sectionIndex) => {
                return (
                  <div key={section.id} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <h1 
                      style={{ 
                        fontSize: '1.5rem',
                        fontWeight: 'bold',
                        padding: '8px 16px',
                        borderRadius: '0.25rem',
                        backgroundColor: '#228B22', 
                        color: '#ffffff',
                        margin: 0
                      }}
                    >
                      {sectionIndex === 0 ? section.title : `${sectionIndex}. ${section.title}`}
                    </h1>
                    {section.subsections && section.subsections.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {section.subsections.map((subsection, subsectionIndex) => {
                          // Skip first section (index 0) - section numbering starts from second section as 1
                          const viewerSectionNumber = sectionIndex === 0 ? null : sectionIndex;
                          // First section subsections: no numbering, just title
                          // Other sections: sectionNumber.1, sectionNumber.2...
                          const viewerSubsectionNumber = sectionIndex === 0 
                            ? null 
                            : `${viewerSectionNumber}.${subsectionIndex + 1}`;
                          currentPageNumber++;
                          return (
                            <div key={subsection.id} style={{ display: 'flex', flexDirection: 'column', gap: '8px', pageBreakAfter: 'always', breakAfter: 'page' }}>
                        <h2
                          style={{ 
                            fontSize: '1.25rem',
                            fontWeight: 'bold',
                            padding: '6px 12px',
                            borderRadius: '0.25rem',
                            backgroundColor: '#228B22', 
                            color: '#ffffff',
                            margin: 0
                          }}
                        >
                          {viewerSubsectionNumber !== null ? `${viewerSubsectionNumber}. ` : ''}{subsection.title || `Subsection #${subsection.id}`}
                        </h2>
                        {subsection.slug === 'summary' && summary ? (
                          <>
                            <div dangerouslySetInnerHTML={{ __html: summary.content || summary.content_html || '' }} />
                            {energySavingOpportunities.length > 0 && (
                              <div style={{ marginTop: '24px' }}>
                                <div style={{ marginBottom: '12px', fontSize: '16px', fontWeight: 'bold' }}>Energy saving opportunities</div>
                                <table style={{ width: '100%', borderCollapse: 'collapse', border: '1px solid #000', color: '#000000' }}>
                                  <thead>
                                    <tr>
                                      <th style={{ backgroundColor: '#a5d6a7', padding: '12px', border: '1px solid #000', textAlign: 'center', width: '40px' }}>No.</th>
                                      <th style={{ backgroundColor: '#a5d6a7', padding: '12px', border: '1px solid #000', textAlign: 'left' }}>Energy saving opportunities</th>
                                      <th style={{ backgroundColor: '#a5d6a7', padding: '12px', border: '1px solid #000', textAlign: 'right' }}>Implementation cost(NIS)</th>
                                      <th style={{ backgroundColor: '#a5d6a7', padding: '8px', border: '1px solid #000', textAlign: 'right' }}>kWh/Year</th>
                                      <th style={{ backgroundColor: '#a5d6a7', padding: '8px', border: '1px solid #000', textAlign: 'right' }}>NIS/Year</th>
                                      <th style={{ backgroundColor: '#a5d6a7', padding: '12px', border: '1px solid #000', textAlign: 'right' }}>SPBP(year)</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {energySavingOpportunities.map((row, index) => {
                                      const spbp = row.saving_nis_per_year > 0
                                        ? row.implementation_cost / row.saving_nis_per_year
                                        : (row.implementation_cost === 0 ? 0 : null);
                                      return (
                                        <tr key={index}>
                                          <td style={{ padding: '10px 12px', border: '1px solid #000', textAlign: 'center' }}>{index + 1}</td>
                                          <td style={{ padding: '10px 12px', border: '1px solid #000' }}>{row.description}</td>
                                          <td style={{ padding: '10px 12px', border: '1px solid #000', textAlign: 'right' }}>{Number(row.implementation_cost).toLocaleString()}</td>
                                          <td style={{ padding: '10px 12px', border: '1px solid #000', textAlign: 'right' }}>{Number(row.saving_kwh_per_year).toLocaleString()}</td>
                                          <td style={{ padding: '10px 12px', border: '1px solid #000', textAlign: 'right' }}>{Number(row.saving_nis_per_year).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}</td>
                                          <td style={{ padding: '10px 12px', border: '1px solid #000', textAlign: 'right' }}>{spbp !== null ? spbp.toFixed(2) : '—'}</td>
                                        </tr>
                                      );
                                    })}
                                    <tr style={{ backgroundColor: '#c8e6c9', fontWeight: 'bold' }}>
                                      <td style={{ padding: '10px 12px', border: '1px solid #000' }} />
                                      <td style={{ padding: '10px 12px', border: '1px solid #000' }}>Total</td>
                                      <td style={{ padding: '10px 12px', border: '1px solid #000', textAlign: 'right' }}>
                                        {energySavingOpportunities.reduce((s, r) => s + (Number(r.implementation_cost) || 0), 0).toLocaleString()}
                                      </td>
                                      <td style={{ padding: '10px 12px', border: '1px solid #000', textAlign: 'right' }}>
                                        {energySavingOpportunities.reduce((s, r) => s + (Number(r.saving_kwh_per_year) || 0), 0).toLocaleString()}
                                      </td>
                                      <td style={{ padding: '10px 12px', border: '1px solid #000', textAlign: 'right' }}>
                                        {energySavingOpportunities.reduce((s, r) => s + (Number(r.saving_nis_per_year) || 0), 0).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                                      </td>
                                      <td style={{ padding: '10px 12px', border: '1px solid #000' }} />
                                    </tr>
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </>
                        ) : subsection.slug === 'introduction' && introduction ? (
                          <div dangerouslySetInnerHTML={{ __html: introduction.content || introduction.content_html || '' }} />
                        ) : subsection.slug === 'abbreviations' && abbreviations.length > 0 ? (
                          <>
                            <div style={{ marginBottom: '12px', fontSize: '14px', fontWeight: 'bold' }}>
                              Table {(() => {
                                // Calculate table number - count tables before this one
                                let tableNum = 1;
                                for (let sIdx = 0; sIdx <= sectionIndex; sIdx++) {
                                  const sec = sections[sIdx];
                                  if (sec.subsections) {
                                    for (let ssIdx = 0; ssIdx < sec.subsections.length; ssIdx++) {
                                      const ss = sec.subsections[ssIdx];
                                      if (sIdx === sectionIndex && ssIdx === subsectionIndex) break;
                                      if ((ss.slug === 'abbreviations' && abbreviations.length > 0) ||
                                          (ss.slug === 'tariffs' && tariffs.length > 0) ||
                                          (ss.slug === 'bills' && bills.length > 0) ||
                                          (ss.slug && ss.slug.startsWith('device_category_') && 
                                           deviceCategoryTables[parseInt(ss.slug.replace('device_category_', ''), 10)]?.rows.length > 0)) {
                                        tableNum++;
                                      }
                                    }
                                  }
                                }
                                return tableNum;
                              })()}: List of abbreviations and their meanings used throughout this document
                            </div>
                            <table style={{ width: '100%', borderCollapse: 'collapse', border: '1px solid #000000', color: '#000000' }}>
                            <thead>
                              <tr>
                                <th style={{ backgroundColor: '#228B22', color: '#ffffff', padding: '8px 12px', border: '1px solid #000000', textAlign: 'left' }}>Abbreviation</th>
                                <th style={{ backgroundColor: '#228B22', color: '#ffffff', padding: '8px 12px', border: '1px solid #000000', textAlign: 'left' }}>Meaning</th>
                              </tr>
                            </thead>
                            <tbody>
                              {abbreviations.map((abbr, idx) => (
                                <tr key={abbr.id || abbr.abbreviation_id || idx}>
                                  <td style={{ padding: '8px 12px', border: '1px solid #000000', color: '#000000' }}>
                                    {abbr.abbreviation || abbr.abbr || abbr.abbreviation_text || ''}
                                  </td>
                                  <td style={{ padding: '8px 12px', border: '1px solid #000000', color: '#000000' }}>
                                    {abbr.meaning || abbr.definition || abbr.meaning_text || ''}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                          </>
                        ) : subsection.slug === 'tariffs' && tariffs.length > 0 ? (
                          <>
                            <div style={{ marginBottom: '12px', fontSize: '14px', fontWeight: 'bold' }}>
                              Table {(() => {
                                // Calculate table number - count tables before this one
                                let tableNum = 1;
                                for (let sIdx = 0; sIdx <= sectionIndex; sIdx++) {
                                  const sec = sections[sIdx];
                                  if (sec.subsections) {
                                    for (let ssIdx = 0; ssIdx < sec.subsections.length; ssIdx++) {
                                      const ss = sec.subsections[ssIdx];
                                      if (sIdx === sectionIndex && ssIdx === subsectionIndex) break;
                                      if ((ss.slug === 'abbreviations' && abbreviations.length > 0) ||
                                          (ss.slug === 'tariffs' && tariffs.length > 0) ||
                                          (ss.slug === 'bills' && bills.length > 0) ||
                                          (ss.slug && ss.slug.startsWith('device_category_') && 
                                           deviceCategoryTables[parseInt(ss.slug.replace('device_category_', ''), 10)]?.rows.length > 0)) {
                                        tableNum++;
                                      }
                                    }
                                  }
                                }
                                return tableNum;
                              })()}: Energy source tariffs showing unit costs per source
                            </div>
                            <table style={{ width: '100%', borderCollapse: 'collapse', border: '1px solid #000000', color: '#000000' }}>
                            <thead>
                              <tr>
                                <th style={{ backgroundColor: '#228B22', color: '#ffffff', padding: '8px 12px', border: '1px solid #000000', textAlign: 'left' }}>Source</th>
                                <th style={{ backgroundColor: '#228B22', color: '#ffffff', padding: '8px 12px', border: '1px solid #000000', textAlign: 'left' }}>Unit Cost</th>
                              </tr>
                            </thead>
                            <tbody>
                              {tariffs.map((tariff, idx) => (
                                <tr key={tariff.id || idx}>
                                  <td style={{ padding: '8px 12px', border: '1px solid #000000', color: '#000000' }}>
                                    {tariff.source?.name || tariff.source_name || 'N/A'}
                                    {tariff.source?.unit && ` (${tariff.source.unit})`}
                                  </td>
                                  <td style={{ padding: '8px 12px', border: '1px solid #000000', color: '#000000' }}>
                                    {tariff.unit_cost ? `₪ ${tariff.unit_cost}` : ''}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                          </>
                        ) : subsection.slug === 'bills' && bills.length > 0 ? (
                          <>
                            {(() => {
                              // Calculate totals
                              const totalEnergy = bills.reduce((sum, bill) => {
                                const energy = typeof bill.energy_consumption_kwh === 'number' 
                                  ? bill.energy_consumption_kwh 
                                  : parseFloat(bill.energy_consumption_kwh ?? '0');
                                return sum + (Number.isFinite(energy) ? energy : 0);
                              }, 0);
                              
                              const totalCost = bills.reduce((sum, bill) => {
                                const cost = typeof bill.value === 'number' ? bill.value : parseFloat(bill.value ?? '0');
                                return sum + (Number.isFinite(cost) ? cost : 0);
                              }, 0);

                              // Calculate table number
                              let tableNum = 1;
                              for (let sIdx = 0; sIdx <= sectionIndex; sIdx++) {
                                const sec = sections[sIdx];
                                if (sec.subsections) {
                                  for (let ssIdx = 0; ssIdx < sec.subsections.length; ssIdx++) {
                                    const ss = sec.subsections[ssIdx];
                                    if (sIdx === sectionIndex && ssIdx === subsectionIndex) break;
                                    if ((ss.slug === 'abbreviations' && abbreviations.length > 0) ||
                                        (ss.slug === 'tariffs' && tariffs.length > 0) ||
                                        (ss.slug === 'bills' && bills.length > 0) ||
                                        (ss.slug && ss.slug.startsWith('device_category_') && 
                                         deviceCategoryTables[parseInt(ss.slug.replace('device_category_', ''), 10)]?.rows.length > 0)) {
                                      tableNum++;
                                    }
                                  }
                                }
                              }

                              // Calculate figure number for the chart
                              let figureNum = 1;
                              for (let sIdx = 0; sIdx <= sectionIndex; sIdx++) {
                                const sec = sections[sIdx];
                                if (sec.subsections) {
                                  for (let ssIdx = 0; ssIdx < sec.subsections.length; ssIdx++) {
                                    const ss = sec.subsections[ssIdx];
                                    if (sIdx === sectionIndex && ssIdx === subsectionIndex && ss.slug === 'bills') break;
                                    // Count charts (bills with chart)
                                    if (ss.slug === 'bills' && bills.length > 0) {
                                      figureNum++;
                                    }
                                    // Count images
                                    if (ss.subsection_type === 'images' && ss.images) {
                                      const imgData = Array.isArray(ss.images) ? ss.images : (typeof ss.images === 'string' ? JSON.parse(ss.images || '[]') : []);
                                      figureNum += imgData.length;
                                    }
                                  }
                                }
                              }

                              // Get humanized period text
                              const periodText = getBillsPeriodText(bills);

                              return (
                                <div style={{ marginBottom: '16px', fontSize: '14px', lineHeight: '1.6' }}>
                                  The total annual electricity consumption is {formatEnergy(totalEnergy)} kWh/{periodText}, which is equivalent to {formatCurrency(totalCost)} NIS/{periodText}, table({tableNum}) shows the electricity consumption for the last {periodText} and illustrated in figure ({figureNum}).
                                </div>
                              );
                            })()}
                            <div style={{ marginBottom: '12px', fontSize: '14px', fontWeight: 'bold' }}>
                              Table {(() => {
                                // Calculate table number - count tables before this one
                                let tableNum = 1;
                                for (let sIdx = 0; sIdx <= sectionIndex; sIdx++) {
                                  const sec = sections[sIdx];
                                  if (sec.subsections) {
                                    for (let ssIdx = 0; ssIdx < sec.subsections.length; ssIdx++) {
                                      const ss = sec.subsections[ssIdx];
                                      if (sIdx === sectionIndex && ssIdx === subsectionIndex) break;
                                      if ((ss.slug === 'abbreviations' && abbreviations.length > 0) ||
                                          (ss.slug === 'tariffs' && tariffs.length > 0) ||
                                          (ss.slug === 'bills' && bills.length > 0) ||
                                          (ss.slug && ss.slug.startsWith('device_category_') && 
                                           deviceCategoryTables[parseInt(ss.slug.replace('device_category_', ''), 10)]?.rows.length > 0)) {
                                        tableNum++;
                                      }
                                    }
                                  }
                                }
                                return tableNum;
                              })()}: {(() => {
                                const periodText = getBillsPeriodText(bills);
                                return `Energy consumption and cost for the last ${periodText}`;
                              })()}
                            </div>
                            <table style={{ width: '100%', borderCollapse: 'collapse', border: '1px solid #000000', color: '#000000' }}>
                              <thead>
                                <tr>
                                  <th style={{ backgroundColor: '#228B22', color: '#ffffff', padding: '8px 12px', border: '1px solid #000000', textAlign: 'left' }}>Month</th>
                                  <th style={{ backgroundColor: '#228B22', color: '#ffffff', padding: '8px 12px', border: '1px solid #000000', textAlign: 'left' }}>Energy Consumption (kWh)</th>
                                  <th style={{ backgroundColor: '#228B22', color: '#ffffff', padding: '8px 12px', border: '1px solid #000000', textAlign: 'left' }}>Energy cost (NIS)</th>
                                </tr>
                              </thead>
                              <tbody>
                                {bills.map((bill, idx) => (
                                  <tr key={bill.id || idx}>
                                    <td style={{ padding: '8px 12px', border: '1px solid #000000', color: '#000000' }}>
                                      {bill.formattedDate || bill.date || ''}
                                    </td>
                                    <td style={{ padding: '8px 12px', border: '1px solid #000000', color: '#000000' }}>
                                      {formatEnergy(bill.energy_consumption_kwh)}
                                    </td>
                                    <td style={{ padding: '8px 12px', border: '1px solid #000000', color: '#000000' }}>
                                      {formatCurrency(bill.value)}
                                    </td>
                                  </tr>
                                ))}
                                {(() => {
                                  const totalEnergy = bills.reduce((sum, bill) => {
                                    const energy = typeof bill.energy_consumption_kwh === 'number' 
                                      ? bill.energy_consumption_kwh 
                                      : parseFloat(bill.energy_consumption_kwh ?? '0');
                                    return sum + (Number.isFinite(energy) ? energy : 0);
                                  }, 0);
                                  
                                  const totalCost = bills.reduce((sum, bill) => {
                                    const cost = typeof bill.value === 'number' ? bill.value : parseFloat(bill.value ?? '0');
                                    return sum + (Number.isFinite(cost) ? cost : 0);
                                  }, 0);

                                  return (
                                    <tr>
                                      <td style={{ padding: '8px 12px', border: '1px solid #000000', color: '#000000', fontWeight: 'bold' }}>Total</td>
                                      <td style={{ padding: '8px 12px', border: '1px solid #000000', color: '#000000', fontWeight: 'bold' }}>
                                        {formatEnergy(totalEnergy)}
                                      </td>
                                      <td style={{ padding: '8px 12px', border: '1px solid #000000', color: '#000000', fontWeight: 'bold' }}>
                                        {formatCurrency(totalCost)}
                                      </td>
                                    </tr>
                                  );
                                })()}
                              </tbody>
                            </table>
                            {/* Line Chart for Bills */}
                            <div style={{ marginTop: '50px', marginBottom: '10px' }}>
                              <div ref={billsChartRef} style={{ width: '100%', height: '400px' }}>
                                <ResponsiveContainer width="100%" height="100%">
                                  <LineChart
                                    data={billsChartData}
                                    margin={{ top: 30, right: 20, left: 80, bottom: 40 }}
                                  >
                                    <CartesianGrid strokeDasharray="3 3" stroke="#e0e0e0" />
                                    <XAxis 
                                      dataKey="month" 
                                      angle={-45}
                                      textAnchor="end"
                                      height={120}
                                      tick={{ fontSize: 11 }}
                                      interval={0}
                                    />
                                    <YAxis 
                                      label={{ value: 'Energy Consumption (kWh)', angle: -90, position: 'insideLeft', style: { fontSize: '12px' } }}
                                      tick={{ fontSize: 11 }}
                                    />
                                    <Tooltip 
                                      formatter={(value: number) => {
                                        return [`${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} kWh`, 'Energy Consumption'];
                                      }}
                                      contentStyle={{ backgroundColor: '#f5f5f5', border: '1px solid #ccc', borderRadius: '4px' }}
                                    />
                                    <Line type="monotone" dataKey="energyConsumption" stroke="#228B22" strokeWidth={2} dot={{ fill: '#228B22', r: 4 }} />
                                  </LineChart>
                                </ResponsiveContainer>
                              </div>
                              {/* Figure caption */}
                              <div style={{ textAlign: 'center', marginTop: '4px', marginBottom: '0px', fontSize: '14px', fontWeight: 'bold' }}>
                                {(() => {
                                  // Calculate figure number by counting figures before this one
                                  let figureNum = 1;
                                  for (let sIdx = 0; sIdx <= sectionIndex; sIdx++) {
                                    const sec = sections[sIdx];
                                    if (sec.subsections) {
                                      for (let ssIdx = 0; ssIdx < sec.subsections.length; ssIdx++) {
                                        const ss = sec.subsections[ssIdx];
                                        if (sIdx === sectionIndex && ssIdx === subsectionIndex && ss.slug === 'bills') break;
                                        // Count charts (bills with chart)
                                        if (ss.slug === 'bills' && bills.length > 0) {
                                          figureNum++;
                                        }
                                        // Count images
                                        if (ss.subsection_type === 'images' && ss.images) {
                                          const imgData = Array.isArray(ss.images) ? ss.images : (typeof ss.images === 'string' ? JSON.parse(ss.images || '[]') : []);
                                          figureNum += imgData.length;
                                        }
                                      }
                                    }
                                  }
                                  const periodText = getBillsPeriodText(bills);
                                  const caption = `Energy consumption and cost for the last ${periodText}`;
                                  return `Figure ${figureNum}: ${caption}`;
                                })()}
                              </div>
                              {/* Bills Analysis (final text) */}
                              {billsAnalysis && (
                                <div style={{ marginTop: '16px', marginBottom: '0px', fontSize: '14px', lineHeight: '1.6', textAlign: 'left', padding: '0 20px' }}>
                                  {billsAnalysis}
                                </div>
                              )}
                              {/* EUI and ECI equations (after final text) */}
                              <EUIECIEquations
                                ref={hvacEquationsRef}
                                totalConditionedSpaceM2={(() => {
                                  const firstHvac = deviceCategories.find(c => c.name && (c.name.toLowerCase().includes('hvac') || c.name.toLowerCase().includes('havac')));
                                  return firstHvac ? getHvacDetailsFromStorage(firstHvac.id)?.totalConditionedSpaceM2 : undefined;
                                })()}
                              />
                            </div>
                          </>
                        ) : subsection.slug === 'electricity_balance' && electricityBalance.length > 0 ? (
                          <>
                            {/* Introduction paragraph */}
                            <div style={{ marginBottom: '20px', fontSize: '14px', lineHeight: '1.6', textAlign: 'left', padding: '0 20px' }}>
                              {(() => {
                                // Calculate table number for reference
                                let tableNum = 1;
                                for (let sIdx = 0; sIdx <= sectionIndex; sIdx++) {
                                  const sec = sections[sIdx];
                                  if (sec.subsections) {
                                    for (let ssIdx = 0; ssIdx < sec.subsections.length; ssIdx++) {
                                      const ss = sec.subsections[ssIdx];
                                      if (sIdx === sectionIndex && ssIdx === subsectionIndex) break;
                                      if ((ss.slug === 'abbreviations' && abbreviations.length > 0) ||
                                          (ss.slug === 'tariffs' && tariffs.length > 0) ||
                                          (ss.slug === 'bills' && bills.length > 0) ||
                                          (ss.slug === 'electricity_balance' && electricityBalance.length > 0) ||
                          (ss.slug === 'energy_balance' && energyBalanceTableData.length > 0) ||
                                          (ss.slug && ss.slug.startsWith('device_category_') && 
                                           deviceCategoryTables[parseInt(ss.slug.replace('device_category_', ''), 10)]?.rows.length > 0)) {
                                        tableNum++;
                                      }
                                    }
                                  }
                                }
                                // Add 1 for the current table
                                tableNum++;
                                return `Electricity balance analysis identifies the distribution of electrical consumption across different load types within the facility. This analysis groups electrical devices by their category to determine which systems consume the most electricity. Table (${tableNum}) shows all the electrical load types (device categories), their total consumption, and percentage from the total electricity consumption. The data is further illustrated in the figures below.`;
                              })()}
                            </div>

                            {/* Table */}
                            <div style={{ marginBottom: '12px', fontSize: '14px', fontWeight: 'bold' }}>
                              Table {(() => {
                                // Calculate table number - count tables before this one
                                let tableNum = 1;
                                for (let sIdx = 0; sIdx <= sectionIndex; sIdx++) {
                                  const sec = sections[sIdx];
                                  if (sec.subsections) {
                                    for (let ssIdx = 0; ssIdx < sec.subsections.length; ssIdx++) {
                                      const ss = sec.subsections[ssIdx];
                                      if (sIdx === sectionIndex && ssIdx === subsectionIndex) break;
                                      if ((ss.slug === 'abbreviations' && abbreviations.length > 0) ||
                                          (ss.slug === 'tariffs' && tariffs.length > 0) ||
                                          (ss.slug === 'bills' && bills.length > 0) ||
                                          (ss.slug === 'electricity_balance' && electricityBalance.length > 0) ||
                          (ss.slug === 'energy_balance' && energyBalanceTableData.length > 0) ||
                                          (ss.slug && ss.slug.startsWith('device_category_') && 
                                           deviceCategoryTables[parseInt(ss.slug.replace('device_category_', ''), 10)]?.rows.length > 0)) {
                                        tableNum++;
                                      }
                                    }
                                  }
                                }
                                return tableNum;
                              })()}: Percentage of Energy Consumption in Different Systems Consumption
                            </div>
                            <table style={{ width: '100%', borderCollapse: 'collapse', border: '1px solid #000000', color: '#000000' }}>
                              <thead>
                                <tr>
                                  <th style={{ backgroundColor: '#228B22', color: '#ffffff', padding: '8px 12px', border: '1px solid #000000', textAlign: 'left' }}>Load Type</th>
                                  <th style={{ backgroundColor: '#228B22', color: '#ffffff', padding: '8px 12px', border: '1px solid #000000', textAlign: 'right' }}>Total Consumption (kWh)</th>
                                  <th style={{ backgroundColor: '#228B22', color: '#ffffff', padding: '8px 12px', border: '1px solid #000000', textAlign: 'right' }}>Percentage (%)</th>
                                </tr>
                              </thead>
                              <tbody>
                                {electricityBalance.filter(row => row.load_type !== 'Total').map((row, idx) => (
                                  <tr key={idx}>
                                    <td style={{ padding: '8px 12px', border: '1px solid #000000', color: '#000000' }}>
                                      {row.load_type}
                                    </td>
                                    <td style={{ padding: '8px 12px', border: '1px solid #000000', color: '#000000', textAlign: 'right' }}>
                                      {row.total_consumption_kwh.toLocaleString(undefined, {
                                        minimumFractionDigits: 2,
                                        maximumFractionDigits: 2,
                                      })}
                                    </td>
                                    <td style={{ padding: '8px 12px', border: '1px solid #000000', color: '#000000', textAlign: 'right' }}>
                                      {row.percentage}%
                                    </td>
                                  </tr>
                                ))}
                                {electricityBalance.filter(row => row.load_type === 'Total').map((row, idx) => (
                                  <tr key={`total-${idx}`}>
                                    <td style={{ padding: '8px 12px', border: '1px solid #000000', color: '#000000', fontWeight: 'bold' }}>
                                      {row.load_type}
                                    </td>
                                    <td style={{ padding: '8px 12px', border: '1px solid #000000', color: '#000000', textAlign: 'right', fontWeight: 'bold' }}>
                                      {row.total_consumption_kwh.toLocaleString(undefined, {
                                        minimumFractionDigits: 2,
                                        maximumFractionDigits: 2,
                                      })}
                                    </td>
                                    <td style={{ padding: '8px 12px', border: '1px solid #000000', color: '#000000', textAlign: 'right', fontWeight: 'bold' }}>
                                      {row.percentage}%
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>

                            {/* Pie Chart */}
                            <div style={{ marginTop: '50px', marginBottom: '10px' }}>
                              <div ref={electricityBalanceChartRef} style={{ width: '100%', height: '400px' }}>
                                <ResponsiveContainer width="100%" height="100%">
                                  <PieChart>
                                    <Pie
                                      data={electricityBalance.filter(row => row.load_type !== 'Total')}
                                      dataKey="percentage"
                                      nameKey="load_type"
                                      cx="50%"
                                      cy="50%"
                                      outerRadius={120}
                                      label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                                    >
                                      {electricityBalance.filter(row => row.load_type !== 'Total').map((entry, index) => {
                                        const colors = ['#228B22', '#32CD32', '#90EE90', '#98FB98', '#ADFF2F', '#7CFC00'];
                                        return <Cell key={`cell-${index}`} fill={colors[index % colors.length]} />;
                                      })}
                                    </Pie>
                                    <Tooltip formatter={(value: number) => `${value}%`} />
                                  </PieChart>
                                </ResponsiveContainer>
                              </div>
                              {/* Figure caption */}
                              <div style={{ textAlign: 'center', marginTop: '4px', marginBottom: '0px', fontSize: '14px', fontWeight: 'bold' }}>
                                {(() => {
                                  // Calculate figure number by counting figures before this one
                                  let figureNum = 1;
                                  for (let sIdx = 0; sIdx <= sectionIndex; sIdx++) {
                                    const sec = sections[sIdx];
                                    if (sec.subsections) {
                                      for (let ssIdx = 0; ssIdx < sec.subsections.length; ssIdx++) {
                                        const ss = sec.subsections[ssIdx];
                                        if (sIdx === sectionIndex && ssIdx === subsectionIndex && ss.slug === 'electricity_balance') break;
                                        // Count charts (bills with chart)
                                        if (ss.slug === 'bills' && bills.length > 0) {
                                          figureNum++;
                                        }
                                        // Count electricity balance charts (pie + sankey)
                                        if (ss.slug === 'electricity_balance' && electricityBalance.length > 0) {
                                          figureNum += 2; // Both pie and sankey
                                        }
                                        // Count images
                                        if (ss.subsection_type === 'images' && ss.images) {
                                          const imgData = Array.isArray(ss.images) ? ss.images : (typeof ss.images === 'string' ? JSON.parse(ss.images || '[]') : []);
                                          figureNum += imgData.length;
                                        }
                                      }
                                    }
                                  }
                                  return `Figure ${figureNum}: Electricity Balance`;
                                })()}
                              </div>
                            </div>

                            {/* Sankey Chart */}
                            {(() => {
                              // Prepare Sankey data
                              const balanceRows = electricityBalance.filter(row => row.load_type !== 'Total');
                              const totalRow = electricityBalance.find(row => row.load_type === 'Total');
                              const formatPercentage = (value?: number | null) => {
                                if (value === null || typeof value === 'undefined' || Number.isNaN(value)) {
                                  return '0%';
                                }
                                const rounded = Math.round(value * 100) / 100;
                                return `${rounded}%`;
                              };

                              // Create nodes: source (Total) + targets (each load type)
                              const nodes = [
                                { label: `Total Energy Consumption (${formatPercentage(totalRow?.percentage ?? 100)})` },
                                ...balanceRows.map(row => ({ label: `${row.load_type} (${formatPercentage(row.percentage)})` }))
                              ];

                              // Create links: from source (index 0) to each target
                              const links = balanceRows.map((row, index) => ({
                                source: 0,
                                target: index + 1,
                                value: row.percentage,
                                label: `${row.load_type}: ${formatPercentage(row.percentage)}`
                              }));

                              const sankeyData: any = {
                                type: 'sankey',
                                node: {
                                  pad: 15,
                                  thickness: 20,
                                  line: {
                                    color: 'black',
                                    width: 0.5
                                  },
                                  label: nodes.map(n => n.label),
                                  color: ['#228B22', ...balanceRows.map((_, i) => {
                                    const colors = ['#32CD32', '#90EE90', '#98FB98', '#ADFF2F', '#7CFC00', '#228B22'];
                                    return colors[i % colors.length];
                                  })]
                                },
                                link: {
                                  source: links.map(l => l.source),
                                  target: links.map(l => l.target),
                                  value: links.map(l => l.value),
                                  label: links.map(l => l.label),
                                  color: links.map(() => 'rgba(34, 139, 34, 0.4)')
                                }
                              };

                              return (
                                <div style={{ marginTop: '50px', marginBottom: '10px' }}>
                                  <div ref={electricityBalanceSankeyRef} style={{ width: '100%', height: '400px' }}>
                                    <Plot
                                      data={[sankeyData]}
                                      layout={{
                                        font: { size: 12 },
                                        height: 400,
                                        margin: { l: 0, r: 0, t: 0, b: 0 }
                                      }}
                                      config={{ displayModeBar: false }}
                                      style={{ width: '100%', height: '100%' }}
                                    />
                                  </div>
                                  {/* Figure caption */}
                                  <div style={{ textAlign: 'center', marginTop: '4px', marginBottom: '0px', fontSize: '14px', fontWeight: 'bold' }}>
                                    {(() => {
                                      // Calculate figure number by counting figures before this one
                                      let figureNum = 1;
                                      for (let sIdx = 0; sIdx <= sectionIndex; sIdx++) {
                                        const sec = sections[sIdx];
                                        if (sec.subsections) {
                                          for (let ssIdx = 0; ssIdx < sec.subsections.length; ssIdx++) {
                                            const ss = sec.subsections[ssIdx];
                                            if (sIdx === sectionIndex && ssIdx === subsectionIndex && ss.slug === 'electricity_balance') break;
                                            // Count charts (bills with chart)
                                            if (ss.slug === 'bills' && bills.length > 0) {
                                              figureNum++;
                                            }
                                            // Count electricity balance pie chart
                                            if (ss.slug === 'electricity_balance' && electricityBalance.length > 0) {
                                              figureNum++; // Pie chart
                                            }
                                            // Count images
                                            if (ss.subsection_type === 'images' && ss.images) {
                                              const imgData = Array.isArray(ss.images) ? ss.images : (typeof ss.images === 'string' ? JSON.parse(ss.images || '[]') : []);
                                              figureNum += imgData.length;
                                            }
                                          }
                                        }
                                      }
                                      // Add 1 for the pie chart that comes before this
                                      figureNum++;
                                      return `Figure ${figureNum}: Load Type Usage Percentage`;
                                    })()}
                                  </div>
                                </div>
                              );
                            })()}

                            {/* Conclusion paragraph */}
                            {electricityBalanceAnalysis && (
                              <div style={{ marginTop: '30px', marginBottom: '0px', fontSize: '14px', lineHeight: '1.6', textAlign: 'left', padding: '0 20px' }}>
                                {electricityBalanceAnalysis}
                              </div>
                            )}
                          </>
                        ) : subsection.slug === 'energy_balance' && energyBalanceTableData.length > 0 ? (
                          <>
                            {/* Analysis paragraph first */}
                            {energyBalanceAnalysis && (
                              <div style={{ marginBottom: '20px', fontSize: '14px', lineHeight: '1.6', textAlign: 'left', padding: '0 20px' }}>
                                {energyBalanceAnalysis.replace(/<[^>]*>/g, '').trim()}
                              </div>
                            )}

                            {/* Energy Balance Summary Table */}
                            <div style={{ marginBottom: '12px', fontSize: '14px', fontWeight: 'bold' }}>
                              Table {(() => {
                                // Calculate table number - count tables before this one
                                let tableNum = 1;
                                for (let sIdx = 0; sIdx <= sectionIndex; sIdx++) {
                                  const sec = sections[sIdx];
                                  if (sec.subsections) {
                                    for (let ssIdx = 0; ssIdx < sec.subsections.length; ssIdx++) {
                                      const ss = sec.subsections[ssIdx];
                                      if (sIdx === sectionIndex && ssIdx === subsectionIndex) break;
                                      if ((ss.slug === 'abbreviations' && abbreviations.length > 0) ||
                                          (ss.slug === 'tariffs' && tariffs.length > 0) ||
                                          (ss.slug === 'bills' && bills.length > 0) ||
                                          (ss.slug === 'electricity_balance' && electricityBalance.length > 0) ||
                          (ss.slug === 'energy_balance' && energyBalanceTableData.length > 0) ||
                                          (ss.slug === 'energy_balance' && energyBalanceTableData.length > 0) ||
                                          (ss.slug === 'general_recommendations' && generalRecommendations.length > 0) ||
                                          (ss.slug && ss.slug.startsWith('device_category_') && 
                                           deviceCategoryTables[parseInt(ss.slug.replace('device_category_', ''), 10)]?.rows.length > 0)) {
                                        tableNum++;
                                      }
                                    }
                                  }
                                }
                                return tableNum;
                              })()}: Energy Balance Summary
                            </div>
                            <div style={{ overflowX: 'auto', marginBottom: '20px' }}>
                              <table style={{ width: '100%', borderCollapse: 'collapse', border: '1px solid #000000', color: '#000000', minWidth: '600px' }}>
                                <thead>
                                  <tr>
                                    <th style={{ backgroundColor: '#228B22', color: '#ffffff', padding: '8px 12px', border: '1px solid #000000', textAlign: 'left', whiteSpace: 'nowrap' }}>Energy Source</th>
                                    <th style={{ backgroundColor: '#228B22', color: '#ffffff', padding: '8px 12px', border: '1px solid #000000', textAlign: 'right', whiteSpace: 'nowrap' }}>Consumption</th>
                                    <th style={{ backgroundColor: '#228B22', color: '#ffffff', padding: '8px 12px', border: '1px solid #000000', textAlign: 'right', whiteSpace: 'nowrap' }}>Cost (NIS)</th>
                                    <th style={{ backgroundColor: '#228B22', color: '#ffffff', padding: '8px 12px', border: '1px solid #000000', textAlign: 'right', whiteSpace: 'nowrap' }}>Energy (kWh)</th>
                                    <th style={{ backgroundColor: '#228B22', color: '#ffffff', padding: '8px 12px', border: '1px solid #000000', textAlign: 'right', whiteSpace: 'nowrap' }}>Percentage</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {energyBalanceTableData.map((row, idx) => {
                                    const isTotal = row.sourceName === 'Total';
                                    return (
                                      <tr key={idx}>
                                        <td style={{ backgroundColor: isTotal ? '#f0f0f0' : 'white', padding: '8px 12px', border: '1px solid #000000', fontWeight: isTotal ? 'bold' : 'normal' }}>
                                          {row.sourceName}
                                        </td>
                                        <td style={{ backgroundColor: isTotal ? '#f0f0f0' : 'white', padding: '8px 12px', border: '1px solid #000000', textAlign: 'right', fontWeight: isTotal ? 'bold' : 'normal' }}>
                                          {isTotal ? '-' : row.consumption.toLocaleString()}
                                        </td>
                                        <td style={{ backgroundColor: isTotal ? '#f0f0f0' : 'white', padding: '8px 12px', border: '1px solid #000000', textAlign: 'right', fontWeight: isTotal ? 'bold' : 'normal' }}>
                                          {row.cost > 0 ? row.cost.toLocaleString() : '-'}
                                        </td>
                                        <td style={{ backgroundColor: isTotal ? '#f0f0f0' : 'white', padding: '8px 12px', border: '1px solid #000000', textAlign: 'right', fontWeight: isTotal ? 'bold' : 'normal' }}>
                                          {row.energyKwh > 0 ? row.energyKwh.toLocaleString() : '-'}
                                        </td>
                                        <td style={{ backgroundColor: isTotal ? '#f0f0f0' : 'white', padding: '8px 12px', border: '1px solid #000000', textAlign: 'right', fontWeight: isTotal ? 'bold' : 'normal' }}>
                                          {row.percentage > 0 ? `${row.percentage}%` : '-'}
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>

                            {/* Pie Chart */}
                            {energyBalanceTableData.filter(row => row.sourceName !== 'Total').length > 0 && (
                              <div style={{ marginTop: '50px', marginBottom: '10px' }}>
                                <div ref={energyBalanceChartRef} style={{ width: '100%', height: '400px' }}>
                                  <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                      <Pie
                                        data={energyBalanceTableData.filter(row => row.sourceName !== 'Total')}
                                        dataKey="percentage"
                                        nameKey="sourceName"
                                        cx="50%"
                                        cy="50%"
                                        outerRadius={120}
                                        label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                                      >
                                        {energyBalanceTableData.filter(row => row.sourceName !== 'Total').map((entry, index) => {
                                          const colors = ['#228B22', '#32CD32', '#90EE90', '#98FB98', '#ADFF2F', '#7CFC00', '#00FF00', '#00CED1'];
                                          return <Cell key={`cell-${index}`} fill={colors[index % colors.length]} />;
                                        })}
                                      </Pie>
                                      <Tooltip formatter={(value: number) => `${value}%`} />
                                    </PieChart>
                                  </ResponsiveContainer>
                                </div>
                                {/* Figure caption */}
                                <div style={{ textAlign: 'center', marginTop: '4px', marginBottom: '0px', fontSize: '14px', fontWeight: 'bold' }}>
                                  {(() => {
                                    // Calculate figure number by counting figures before this one
                                    let figureNum = 1;
                                    for (let sIdx = 0; sIdx <= sectionIndex; sIdx++) {
                                      const sec = sections[sIdx];
                                      if (sec.subsections) {
                                        for (let ssIdx = 0; ssIdx < sec.subsections.length; ssIdx++) {
                                          const ss = sec.subsections[ssIdx];
                                          if (sIdx === sectionIndex && ssIdx === subsectionIndex && ss.slug === 'energy_balance') break;
                                          // Count charts (bills with chart)
                                          if (ss.slug === 'bills' && bills.length > 0) {
                                            figureNum++;
                                          }
                                          // Count electricity balance charts (pie + sankey)
                                          if (ss.slug === 'electricity_balance' && electricityBalance.length > 0) {
                                            figureNum += 2; // Both pie and sankey
                                          }
                                          // Count energy balance chart
                                          if (ss.slug === 'energy_balance' && energyBalanceTableData.length > 0) {
                                            figureNum++; // Pie chart
                                          }
                                          // Count images
                                          if (ss.subsection_type === 'images' && ss.images) {
                                            const imgData = Array.isArray(ss.images) ? ss.images : (typeof ss.images === 'string' ? JSON.parse(ss.images || '[]') : []);
                                            figureNum += imgData.length;
                                          }
                                        }
                                      }
                                    }
                                    return `Figure ${figureNum}: Energy Balance by Source`;
                                  })()}
                                </div>
                              </div>
                            )}
                          </>
                        ) : subsection.slug === 'general_recommendations' ? (
                          generalRecommendations.length > 0 ? (
                            <div style={{ padding: '0 20px', marginBottom: '20px' }}>
                              <ul style={{ 
                                listStyleType: 'disc', 
                                paddingLeft: '30px', 
                                margin: 0,
                                fontSize: '14px',
                                lineHeight: '1.8',
                                textAlign: 'left'
                              }}>
                                {generalRecommendations.map((rec, idx) => (
                                  <li key={idx} style={{ marginBottom: '8px', color: '#000000' }}>
                                    {rec.text}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ) : (
                            <div style={{ padding: '0 20px', marginBottom: '20px', fontSize: '14px', color: '#666', fontStyle: 'italic' }}>
                              No general recommendations available. Please add recommendations in the property view.
                            </div>
                          )
                        ) : subsection.slug === 'pf_factor_correction' ? (
                          <div style={{ padding: '0 20px', marginBottom: '20px' }}>
                            <div
                              style={{ fontSize: '14px', lineHeight: '1.8', textAlign: 'left', color: '#000000' }}
                              dangerouslySetInnerHTML={{ __html: subsection.content_html || DEFAULT_PF_FACTOR_CORRECTION_HTML }}
                            />
                            <div style={{ overflowX: 'auto', marginTop: '20px', marginBottom: '20px' }}>
                              <table style={{ width: '100%', borderCollapse: 'collapse', border: '1px solid #000000', color: '#000000', minWidth: '600px' }}>
                                <thead>
                                  <tr>
                                    <th style={{ backgroundColor: '#228B22', color: '#ffffff', padding: '8px 12px', border: '1px solid #000000', textAlign: 'left' }}>Month</th>
                                    <th style={{ backgroundColor: '#228B22', color: '#ffffff', padding: '8px 12px', border: '1px solid #000000', textAlign: 'right' }}>P (kWh)</th>
                                    <th style={{ backgroundColor: '#228B22', color: '#ffffff', padding: '8px 12px', border: '1px solid #000000', textAlign: 'right' }}>Q (kVAR)</th>
                                    <th style={{ backgroundColor: '#228B22', color: '#ffffff', padding: '8px 12px', border: '1px solid #000000', textAlign: 'right' }}>S (kVA)</th>
                                    <th style={{ backgroundColor: '#228B22', color: '#ffffff', padding: '8px 12px', border: '1px solid #000000', textAlign: 'right' }}>PF</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {PF_POWER_FACTOR_TABLE_ROWS.map((row, idx) => (
                                    <tr key={idx} style={{ backgroundColor: row.month === 'Total' ? '#f0f0f0' : undefined }}>
                                      <td style={{ padding: '8px 12px', border: '1px solid #000000', fontWeight: row.month === 'Total' ? 'bold' : undefined }}>{row.month}</td>
                                      <td style={{ padding: '8px 12px', border: '1px solid #000000', textAlign: 'right', fontWeight: row.month === 'Total' ? 'bold' : undefined }}>{row.p.toLocaleString()}</td>
                                      <td style={{ padding: '8px 12px', border: '1px solid #000000', textAlign: 'right', fontWeight: row.month === 'Total' ? 'bold' : undefined }}>{row.q.toLocaleString()}</td>
                                      <td style={{ padding: '8px 12px', border: '1px solid #000000', textAlign: 'right', fontWeight: row.month === 'Total' ? 'bold' : undefined }}>{row.s.toFixed(2)}</td>
                                      <td style={{ padding: '8px 12px', border: '1px solid #000000', textAlign: 'right', fontWeight: row.month === 'Total' ? 'bold' : undefined }}>{row.pf.toFixed(6)}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                            <div style={{ fontSize: '14px', lineHeight: '1.8', marginBottom: '12px' }}>
                              <div style={{ marginBottom: '8px' }}>At Avg PF=0.88 the KVAR needed will be:-</div>
                              <div style={{ marginBottom: '4px' }}>KVAR needed = Real Power × Table Factor</div>
                              <div style={{ marginBottom: '16px' }}>= 191,170 × 0.114 = 21,793 KVAR</div>
                              <div style={{ marginBottom: '8px' }}>At min. PF=0.72 the KVAR needed will be:-</div>
                              <div style={{ marginBottom: '4px' }}>KVAR needed = Real Power × Table Factor</div>
                              <div>= 191,170 × 0.538 = 102,849 KVAR</div>
                            </div>
                          </div>
                        ) : subsection.subsection_type === 'images' ? (
                          (() => {
                            console.log('Rendering images subsection:', subsection.id, 'Type:', subsection.subsection_type, 'Images field:', subsection.images, 'Full subsection:', subsection);
                            // Handle images - could be array of objects {base64, caption} or {path, caption}, or strings, JSON string, or null
                            let imageData: Array<{ path?: string; base64?: string; caption?: string }> = [];
                            if (Array.isArray(subsection.images)) {
                              // Check if it's an array of objects with base64/path/caption or just strings
                              imageData = subsection.images.map((img: any) => {
                                if (typeof img === 'string') {
                                  // If it's a base64 string, use it directly
                                  if (img.startsWith('data:image/')) {
                                    return { base64: img };
                                  }
                                  return { path: img };
                                } else if (img && typeof img === 'object') {
                                  // Support both base64 and path for backward compatibility
                                  return { 
                                    base64: img.base64, 
                                    path: img.path, 
                                    caption: img.caption 
                                  };
                                } else {
                                  return { path: String(img) };
                                }
                              });
                              console.log('Images is array:', imageData);
                            } else if (typeof subsection.images === 'string') {
                              const imagesString: string = subsection.images; // Store in variable to preserve type
                              try {
                                const parsed = JSON.parse(imagesString);
                                if (Array.isArray(parsed)) {
                                  imageData = parsed.map((img: any) => {
                                    if (typeof img === 'string') {
                                      if (img.startsWith('data:image/')) {
                                        return { base64: img };
                                      }
                                      return { path: img };
                                    } else if (img && typeof img === 'object') {
                                      return { 
                                        base64: img.base64, 
                                        path: img.path, 
                                        caption: img.caption 
                                      };
                                    } else {
                                      return { path: String(img) };
                                    }
                                  });
                                } else {
                                  if (imagesString.startsWith('data:image/')) {
                                    imageData = [{ base64: imagesString }];
                                  } else {
                                    imageData = [{ path: imagesString }];
                                  }
                                }
                                console.log('Images parsed from JSON:', imageData);
                              } catch {
                                // If not JSON, treat as single image URL or base64
                                if (imagesString.startsWith('data:image/')) {
                                  imageData = [{ base64: imagesString }];
                                } else {
                                  imageData = [{ path: imagesString }];
                                }
                                console.log('Images is single string:', imageData);
                              }
                            } else if (subsection.images) {
                              imageData = [{ path: String(subsection.images) }];
                              console.log('Images converted to string array:', imageData);
                            } else {
                              console.log('No images found in subsection');
                            }
                            
                            console.log('Final imageData:', imageData);
                            
                            if (imageData.length === 0) {
                              // Show text if available, even if no images
                              if (subsection.content_html) {
                                return (
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                                    <div 
                                      style={{ marginBottom: '16px' }}
                                      dangerouslySetInnerHTML={{ __html: subsection.content_html }}
                                    />
                                    <div style={{ padding: '16px', border: '1px solid #e5e7eb', backgroundColor: '#f9fafb', borderRadius: '4px' }}>
                                      No images available for this subsection.
                                    </div>
                                  </div>
                                );
                              }
                              return (
                                <div style={{ padding: '16px', border: '1px solid red', backgroundColor: '#ffe6e6' }}>
                                  No images available for this subsection. (Debug: subsection_type={String(subsection.subsection_type)}, images={JSON.stringify(subsection.images)}, slug={subsection.slug})
                                </div>
                              );
                            }
                            
                            // Construct full URLs for images - use same logic as loadImageAsDataUrl
                            const baseUrl = getApiBaseUrl();
                            return (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                                {/* Display text content (content_html) BEFORE images if available */}
                                {subsection.content_html && (
                                  <div 
                                    style={{ 
                                      marginBottom: imageData.length > 0 ? '16px' : '0',
                                      padding: '0 20px'
                                    }}
                                    dangerouslySetInnerHTML={{ __html: subsection.content_html }}
                                  />
                                )}
                                {/* Display images after the text content */}
                                {imageData.map((imageItem, idx) => {
                                  // Use base64 if available, otherwise use path
                                  const imageUrl = imageItem.base64 || imageItem.path || '';
                                  // Backend now returns full URLs, but handle both cases for backward compatibility
                                  let fullUrl = imageUrl;
                                  // If it's base64, use it directly
                                  if (!imageUrl.startsWith('data:') && !/^https?:\/\//i.test(imageUrl)) {
                                    // If it already starts with storage/, use it as-is
                                    if (imageUrl.startsWith('storage/') || imageUrl.startsWith('/storage/')) {
                                      fullUrl = imageUrl.startsWith('/') ? imageUrl : `/${imageUrl}`;
                                    } else {
                                      // Prepend storage/ to paths like documents/images/...
                                      // Remove leading slash if present, then prepend storage/
                                      fullUrl = `storage/${imageUrl.replace(/^\//, '')}`;
                                    }
                                    fullUrl = `${baseUrl.replace(/\/$/, '')}${fullUrl.startsWith('/') ? '' : '/'}${fullUrl.replace(/^\//, '')}`;
                                  }
                                  // If it's already a full URL (from backend) or base64, use it directly
                                  
                                  console.log('Rendering image:', idx, 'Original URL:', imageUrl, 'Full URL:', fullUrl, 'Caption:', imageItem.caption, 'Is base64:', !!imageItem.base64);
                                  
                                  return (
                                    <div key={idx} style={{ marginBottom: '16px', position: 'relative' }}>
                                      <img
                                        src={fullUrl}
                                        alt={imageItem.caption || `Subsection content ${idx + 1}`}
                                        style={{
                                          maxWidth: '100%',
                                          height: 'auto',
                                          display: 'block',
                                          margin: '0 auto',
                                          border: '2px solid #228B22',
                                          padding: '8px'
                                        }}
                                        onError={(e) => {
                                          console.error('Image failed to load:', fullUrl);
                                          console.error('Original imageUrl:', imageUrl);
                                          // Show error message
                                          const imgElement = e.currentTarget;
                                          const parent = imgElement.parentElement;
                                          if (parent && !parent.querySelector('.image-error')) {
                                            const errorDiv = document.createElement('div');
                                            errorDiv.className = 'image-error';
                                            errorDiv.textContent = `Image not found: ${imageUrl}`;
                                            errorDiv.style.cssText = 'padding: 16px; border: 1px solid red; background-color: #ffe6e6; color: red; margin: 8px 0; text-align: center;';
                                            parent.appendChild(errorDiv);
                                            imgElement.style.display = 'none';
                                          }
                                        }}
                                        onLoad={() => {
                                          console.log('Image loaded successfully:', fullUrl);
                                        }}
                                      />
                                      {(() => {
                                        // Calculate figure number by counting figures before this one
                                        let figureNum = 1;
                                        for (let sIdx = 0; sIdx <= sectionIndex; sIdx++) {
                                          const sec = sections[sIdx];
                                          if (sec.subsections) {
                                            for (let ssIdx = 0; ssIdx < sec.subsections.length; ssIdx++) {
                                              const ss = sec.subsections[ssIdx];
                                              // Count charts (bills with chart)
                                              if (ss.slug === 'bills' && bills.length > 0) {
                                                figureNum++;
                                              }
                                              // Count images
                                              if (ss.subsection_type === 'images' && ss.images) {
                                                const imgData = Array.isArray(ss.images) ? ss.images : (typeof ss.images === 'string' ? JSON.parse(ss.images || '[]') : []);
                                                if (sIdx === sectionIndex && ssIdx === subsectionIndex) {
                                                  // We're in the current subsection, count only images before current one
                                                  const currentIdx = imageData.findIndex(img => img.path === imageItem.path);
                                                  figureNum += currentIdx;
                                                } else {
                                                  figureNum += imgData.length;
                                                }
                                              }
                                            }
                                          }
                                        }
                                        const caption = imageItem.caption || 'Image';
                                        return (
                                          <div style={{
                                            textAlign: 'center',
                                            marginTop: '8px',
                                            fontWeight: 'bold',
                                            color: '#666',
                                            fontSize: '14px'
                                          }}>
                                            Figure {figureNum}: {caption}
                                          </div>
                                        );
                                      })()}
                                    </div>
                                  );
                                })}
                              </div>
                            );
                          })()
                        ) : (
                          subsectionStrategyManager.renderViewer(subsection, {})
                        )}
                              <div style={{ textAlign: 'center', marginTop: '16px', fontSize: '1rem', fontWeight: 'bold' }}>
                                {currentPageNumber}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              });
            })()}
            </div>
          </div>
        </div>
        
        {/* Drawer - Opens from right, takes 30% of screen */}
        <div
          style={{
            position: 'fixed',
            top: 0,
            right: 0,
            width: '30%',
            height: '100vh',
            backgroundColor: '#ffffff',
            boxShadow: '-2px 0 8px rgba(0,0,0,0.15)',
            zIndex: 1001,
            display: 'flex',
            flexDirection: 'column',
            transition: 'transform 0.3s ease',
            transform: isDrawerOpen ? 'translateX(0)' : 'translateX(100%)'
          }}
        >
            {/* Drawer Header */}
            <div
              style={{
                padding: '16px 20px',
                borderBottom: '1px solid #e5e7eb',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                backgroundColor: '#f9fafb'
              }}
            >
              <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 600, color: '#1f2937' }}>
                Chat with AI
              </h2>
              <button
                onClick={() => setIsDrawerOpen(false)}
                style={{
                  background: 'none',
                  border: 'none',
                  fontSize: '24px',
                  cursor: 'pointer',
                  color: '#6b7280',
                  padding: '4px 8px',
                  borderRadius: '4px',
                  transition: 'background-color 0.2s'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = '#e5e7eb';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = 'transparent';
                }}
                aria-label="Close drawer"
              >
                ×
              </button>
            </div>
            
            {/* Drawer Content */}
            <div
              ref={drawerContentRef}
              style={{
                flex: 1,
                overflowY: 'auto',
                padding: '20px',
                display: 'flex',
                flexDirection: 'column'
              }}
            >
              {/* Chat messages area */}
              <div style={{ flex: 1, overflowY: 'auto', padding: '10px 0' }}>
                {chatMessages.length === 0 ? (
                  <div style={{ 
                    display: 'flex', 
                    alignItems: 'center', 
                    justifyContent: 'center', 
                    height: '100%',
                    color: '#9ca3af',
                    fontSize: '14px'
                  }}>
                    Start a conversation...
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    {chatMessages.map((msg, idx) => {
                      const isLastMessage = idx === chatMessages.length - 1;
                      const isStreaming = isLastMessage && msg.role === 'assistant' && isLoadingChat;
                      const showCopyButton = msg.role === 'assistant' && !isStreaming && msg.content.trim().length > 0;
                      
                      return (
                        <div
                          key={idx}
                          style={{
                            alignSelf: msg.role === 'user' ? 'flex-end' : 'flex-start',
                            maxWidth: '80%',
                            position: 'relative'
                          }}
                        >
                          {showCopyButton && (
                            <button
                              onClick={async (e) => {
                                try {
                                  await navigator.clipboard.writeText(msg.content);
                                  // Optional: Show a brief success message
                                  const button = e.currentTarget;
                                  const originalColor = button.style.color;
                                  button.style.color = '#22c55e';
                                  setTimeout(() => {
                                    button.style.color = originalColor;
                                  }, 1000);
                                } catch (err) {
                                  console.error('Failed to copy text:', err);
                                }
                              }}
                              style={{
                                position: 'absolute',
                                top: '8px',
                                right: '8px',
                                background: 'rgba(255, 255, 255, 0.9)',
                                border: '1px solid #e5e7eb',
                                borderRadius: '4px',
                                padding: '4px 6px',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: '12px',
                                color: '#6b7280',
                                transition: 'all 0.2s ease',
                                zIndex: 10
                              }}
                              onMouseEnter={(e) => {
                                e.currentTarget.style.backgroundColor = '#f3f4f6';
                                e.currentTarget.style.borderColor = '#d1d5db';
                                e.currentTarget.style.color = '#374151';
                              }}
                              onMouseLeave={(e) => {
                                e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.9)';
                                e.currentTarget.style.borderColor = '#e5e7eb';
                                e.currentTarget.style.color = '#6b7280';
                              }}
                              title="Copy to clipboard"
                            >
                              <FaCopy size={12} />
                            </button>
                          )}
                          <div
                            style={{
                              padding: '12px 16px',
                              borderRadius: '8px',
                              backgroundColor: msg.role === 'user' ? '#2563eb' : '#f3f4f6',
                              color: msg.role === 'user' ? '#ffffff' : '#1f2937',
                              fontSize: '14px',
                              lineHeight: '1.5',
                              whiteSpace: 'pre-wrap',
                              wordWrap: 'break-word',
                              paddingTop: showCopyButton ? '32px' : '12px'
                            }}
                          >
                            {msg.content}
                          </div>
                        </div>
                      );
                    })}
                    {isLoadingChat && (
                      <div
                        style={{
                          alignSelf: 'flex-start',
                          maxWidth: '80%',
                          padding: '12px 16px',
                          borderRadius: '8px',
                          backgroundColor: '#f3f4f6',
                          color: '#1f2937',
                          fontSize: '14px'
                        }}
                      >
                        <span>Thinking...</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
              
              {/* Action buttons above text area */}
              <div style={{ padding: '8px 4px 4px 4px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <button
                  onClick={() => setIsAddToContextModalOpen(true)}
                  style={{
                    padding: '6px 12px',
                    fontSize: '12px',
                    fontWeight: '500',
                    color: '#2563eb',
                    backgroundColor: 'transparent',
                    border: '1px solid #2563eb',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    transition: 'all 0.2s ease'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = '#eff6ff';
                    e.currentTarget.style.borderColor = '#1d4ed8';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = 'transparent';
                    e.currentTarget.style.borderColor = '#2563eb';
                  }}
                >
                  Add to Context
                </button>
                
                {/* Clear conversation button - only visible when there are messages */}
                {chatMessages.length > 0 && (
                  <button
                    onClick={async () => {
                      if (reportId && window.confirm('Are you sure you want to clear this conversation?')) {
                        try {
                          const apiUrl = getApiUrl();
                          const token = getAuthToken();
                          
                          const response = await fetch(`${apiUrl}/chat/conversation/${reportId}`, {
                            method: 'DELETE',
                            headers: {
                              'Authorization': token ? `Bearer ${token}` : '',
                            },
                          });

                          if (response.ok) {
                            setChatMessages([]);
                            showNotification('Conversation cleared', 'success');
                          } else {
                            showNotification('Failed to clear conversation', 'error');
                          }
                        } catch (error) {
                          console.error('Error clearing conversation:', error);
                          showNotification('Failed to clear conversation', 'error');
                        }
                      }
                    }}
                    style={{
                      padding: '6px 12px',
                      fontSize: '12px',
                      fontWeight: '500',
                      color: '#6b7280',
                      backgroundColor: 'transparent',
                      border: '1px solid #d1d5db',
                      borderRadius: '6px',
                      cursor: 'pointer',
                      transition: 'all 0.2s ease'
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.backgroundColor = '#f3f4f6';
                      e.currentTarget.style.borderColor = '#9ca3af';
                      e.currentTarget.style.color = '#374151';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.backgroundColor = 'transparent';
                      e.currentTarget.style.borderColor = '#d1d5db';
                      e.currentTarget.style.color = '#6b7280';
                    }}
                  >
                    Clear Conversation
                  </button>
                )}
              </div>
              
              {/* Selected context items display */}
              {(contextOptions.abbreviations || 
                contextOptions.tariffs || 
                contextOptions.summary || 
                contextOptions.introduction || 
                contextOptions.energyBills || 
                contextOptions.deviceCategories.length > 0) && (
                <div style={{ 
                  padding: '8px 4px', 
                  marginTop: '4px',
                  marginBottom: '4px',
                  backgroundColor: '#f0f9ff',
                  border: '1px solid #bae6fd',
                  borderRadius: '6px',
                  fontSize: '12px'
                }}>
                  <div style={{ 
                    color: '#0369a1', 
                    fontWeight: '500', 
                    marginBottom: '6px',
                    fontSize: '11px',
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px'
                  }}>
                    Context items for next message:
                  </div>
                  <div style={{ 
                    display: 'flex', 
                    flexWrap: 'wrap', 
                    gap: '6px' 
                  }}>
                    {contextOptions.abbreviations && (
                      <span 
                        onClick={() => setContextOptions(prev => ({ ...prev, abbreviations: false }))}
                        style={{
                          padding: '4px 8px',
                          backgroundColor: '#2563eb',
                          color: '#ffffff',
                          borderRadius: '4px',
                          fontSize: '11px',
                          fontWeight: '500',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          transition: 'background-color 0.2s'
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.backgroundColor = '#1d4ed8';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.backgroundColor = '#2563eb';
                        }}
                        title="Click to remove"
                      >
                        Abbreviations
                        <span style={{ fontSize: '10px', marginLeft: '2px' }}>×</span>
                      </span>
                    )}
                    {contextOptions.tariffs && (
                      <span 
                        onClick={() => setContextOptions(prev => ({ ...prev, tariffs: false }))}
                        style={{
                          padding: '4px 8px',
                          backgroundColor: '#2563eb',
                          color: '#ffffff',
                          borderRadius: '4px',
                          fontSize: '11px',
                          fontWeight: '500',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          transition: 'background-color 0.2s'
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.backgroundColor = '#1d4ed8';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.backgroundColor = '#2563eb';
                        }}
                        title="Click to remove"
                      >
                        Tariffs
                        <span style={{ fontSize: '10px', marginLeft: '2px' }}>×</span>
                      </span>
                    )}
                    {contextOptions.summary && (
                      <span 
                        onClick={() => setContextOptions(prev => ({ ...prev, summary: false }))}
                        style={{
                          padding: '4px 8px',
                          backgroundColor: '#2563eb',
                          color: '#ffffff',
                          borderRadius: '4px',
                          fontSize: '11px',
                          fontWeight: '500',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          transition: 'background-color 0.2s'
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.backgroundColor = '#1d4ed8';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.backgroundColor = '#2563eb';
                        }}
                        title="Click to remove"
                      >
                        Summary
                        <span style={{ fontSize: '10px', marginLeft: '2px' }}>×</span>
                      </span>
                    )}
                    {contextOptions.introduction && (
                      <span 
                        onClick={() => setContextOptions(prev => ({ ...prev, introduction: false }))}
                        style={{
                          padding: '4px 8px',
                          backgroundColor: '#2563eb',
                          color: '#ffffff',
                          borderRadius: '4px',
                          fontSize: '11px',
                          fontWeight: '500',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          transition: 'background-color 0.2s'
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.backgroundColor = '#1d4ed8';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.backgroundColor = '#2563eb';
                        }}
                        title="Click to remove"
                      >
                        Introduction
                        <span style={{ fontSize: '10px', marginLeft: '2px' }}>×</span>
                      </span>
                    )}
                    {contextOptions.energyBills && (
                      <span 
                        onClick={() => setContextOptions(prev => ({ ...prev, energyBills: false }))}
                        style={{
                          padding: '4px 8px',
                          backgroundColor: '#2563eb',
                          color: '#ffffff',
                          borderRadius: '4px',
                          fontSize: '11px',
                          fontWeight: '500',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          transition: 'background-color 0.2s'
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.backgroundColor = '#1d4ed8';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.backgroundColor = '#2563eb';
                        }}
                        title="Click to remove"
                      >
                        Energy Bills
                        <span style={{ fontSize: '10px', marginLeft: '2px' }}>×</span>
                      </span>
                    )}
                    {contextOptions.deviceCategories.length > 0 && 
                      contextOptions.deviceCategories.map(categoryId => {
                        const category = deviceCategories.find(cat => cat.id === categoryId);
                        return category ? (
                          <span 
                            key={categoryId}
                            onClick={() => setContextOptions(prev => ({
                              ...prev,
                              deviceCategories: prev.deviceCategories.filter(id => id !== categoryId)
                            }))}
                            style={{
                              padding: '4px 8px',
                              backgroundColor: '#2563eb',
                              color: '#ffffff',
                              borderRadius: '4px',
                              fontSize: '11px',
                              fontWeight: '500',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              transition: 'background-color 0.2s'
                            }}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.backgroundColor = '#1d4ed8';
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.backgroundColor = '#2563eb';
                            }}
                            title="Click to remove"
                          >
                            {category.name}
                            <span style={{ fontSize: '10px', marginLeft: '2px' }}>×</span>
                          </span>
                        ) : null;
                      })
                    }
                  </div>
                </div>
              )}
              
              {/* Text input area at the bottom */}
              <div style={{ padding: '8px 4px', position: 'relative', backgroundColor: '#ffffff' }}>
                <textarea
                  ref={textareaRef}
                  placeholder="Type your message..."
                  value={chatMessage}
                  onChange={(e) => {
                    setChatMessage(e.target.value);
                    // Auto-resize textarea
                    const textarea = e.target;
                    textarea.style.height = 'auto';
                    const drawerHeight = drawerContentRef.current?.clientHeight || window.innerHeight;
                    const maxHeight = drawerHeight * 0.5; // 50% of drawer height
                    const newHeight = Math.min(textarea.scrollHeight, maxHeight);
                    textarea.style.height = `${newHeight}px`;
                    textarea.style.overflowY = textarea.scrollHeight > maxHeight ? 'auto' : 'hidden';
                  }}
                  style={{
                    width: 'calc(100% - 8px)',
                    padding: '12px 12px 40px 12px',
                    borderRadius: '8px',
                    border: '1px solid #c0c0c0',
                    backgroundColor: '#ffffff',
                    fontSize: '14px',
                    fontFamily: 'inherit',
                    resize: 'none',
                    outline: 'none',
                    minHeight: '78px',
                    boxShadow: 'none',
                    overflowY: 'hidden'
                  }}
                  onFocus={(e) => {
                    e.currentTarget.style.borderColor = '#a0a0a0';
                  }}
                  onBlur={(e) => {
                    e.currentTarget.style.borderColor = '#c0c0c0';
                  }}
                />
                {/* Container for counter and send button */}
                <div style={{
                  position: 'absolute',
                  bottom: '18px',
                  left: '10px',
                  height: '30px',
                  display: 'flex',
                  width: 'calc(100% - 19px)',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '0px 12px',
                  background: '#fff',
                  borderRadius: '0px 0px 8px 8px'
                }}>
                  {/* Character counter - positioned on the left */}
                  {chatMessage.length > 0 && (
                    <div style={{ 
                      fontSize: '12px',
                      color: '#9ca3af',
                      pointerEvents: 'none'
                    }}>
                      {chatMessage.length} character{chatMessage.length !== 1 ? 's' : ''}
                    </div>
                  )}
                  {chatMessage.length === 0 && <div></div>}
                  {/* Send/Stop button - positioned on the right */}
                  {!isLoadingChat ? (
                    <button
                    onClick={async () => {
                      if (chatMessage.trim().length > 0) {
                        const userMessage = chatMessage.trim();
                        setChatMessage('');
                        
                        // Capture context options before resetting (they're only for the current API call)
                        const currentContextOptions = { ...contextOptions };
                        
                        // Reset context options after sending
                        setContextOptions({
                          abbreviations: false,
                          tariffs: false,
                          summary: false,
                          introduction: false,
                          energyBills: false,
                          deviceCategories: []
                        });
                        
                        // Add user message to chat
                        setChatMessages(prev => [...prev, { role: 'user', content: userMessage }]);
                        setIsLoadingChat(true);
                        
                        // Create AbortController for cancellation
                        const controller = new AbortController();
                        setAbortController(controller);
                        
                        try {
                          const apiUrl = getApiUrl();
                          const token = getAuthToken();
                          
                          if (!reportId) {
                            throw new Error('Report ID is required');
                          }
                          
                          const response = await fetch(`${apiUrl}/chat`, {
                            method: 'POST',
                            headers: {
                              'Content-Type': 'application/json',
                              'Authorization': token ? `Bearer ${token}` : '',
                              'Accept': 'text/event-stream',
                            },
                            body: JSON.stringify({
                              message: userMessage,
                              report_id: reportId,
                              settings: {
                                abbreviations: currentContextOptions.abbreviations,
                                tariffs: currentContextOptions.tariffs,
                                summary: currentContextOptions.summary,
                                introduction: currentContextOptions.introduction,
                                energyBills: currentContextOptions.energyBills,
                                deviceCategories: currentContextOptions.deviceCategories
                              }
                            }),
                            signal: controller.signal,
                          });

                        if (!response.ok) {
                          throw new Error('Failed to get response from AI');
                        }

                        const reader = response.body?.getReader();
                        const decoder = new TextDecoder();
                        
                        // Add assistant message placeholder
                        setChatMessages(prev => [...prev, { role: 'assistant', content: '' }]);

                        if (reader) {
                          let assistantMessage = '';
                          let buffer = '';
                          
                          const updateMessage = (content: string) => {
                            assistantMessage = content;
                            setChatMessages(prev => {
                              const updated = [...prev];
                              const lastIndex = updated.length - 1;
                              if (lastIndex >= 0 && updated[lastIndex].role === 'assistant') {
                                updated[lastIndex] = {
                                  role: 'assistant',
                                  content: assistantMessage
                                };
                              }
                              return updated;
                            });
                          };
                          
                          while (true) {
                            const { done, value } = await reader.read();
                            
                            if (done) break;
                            
                            const chunk = decoder.decode(value, { stream: true });
                            buffer += chunk;
                            
                            // Process complete lines
                            const lines = buffer.split('\n');
                            // Keep the last incomplete line in buffer
                            buffer = lines.pop() || '';
                            
                            for (const line of lines) {
                              if (line.startsWith('data: ')) {
                                const data = line.substring(6).trim();
                                
                                if (data === '[DONE]') {
                                  continue;
                                }
                                
                                if (data) {
                                  try {
                                    const parsed = JSON.parse(data);
                                    
                                    if (parsed.content) {
                                      assistantMessage += parsed.content;
                                      updateMessage(assistantMessage);
                                    } else if (parsed.error) {
                                      throw new Error(parsed.error);
                                    }
                                  } catch (e) {
                                    // Skip invalid JSON - might be partial data
                                    console.warn('Failed to parse SSE data:', data, e);
                                  }
                                }
                              }
                            }
                          }
                          
                          // Process any remaining buffer
                          if (buffer.trim()) {
                            const line = buffer.trim();
                            if (line.startsWith('data: ')) {
                              const data = line.substring(6).trim();
                              if (data && data !== '[DONE]') {
                                try {
                                  const parsed = JSON.parse(data);
                                  if (parsed.content) {
                                    assistantMessage += parsed.content;
                                    updateMessage(assistantMessage);
                                  }
                                } catch (e) {
                                  // Ignore parse errors for incomplete data
                                }
                              }
                            }
                          }
                        }
                      } catch (error: any) {
                        // Don't show error if it was aborted
                        if (error.name !== 'AbortError') {
                          console.error('Error sending message:', error);
                          setChatMessages(prev => [...prev, { 
                            role: 'assistant', 
                            content: 'Sorry, I encountered an error. Please try again.' 
                          }]);
                        }
                      } finally {
                        setIsLoadingChat(false);
                        setAbortController(null);
                      }
                    }
                  }}
                  disabled={chatMessage.trim().length === 0}
                  style={{
                    width: '28px',
                    height: '28px',
                    borderRadius: '50%',
                    border: '1px solid #c0c0c0',
                    backgroundColor: '#ffffff',
                    color: '#808080',
                    cursor: chatMessage.trim().length > 0 ? 'pointer' : 'not-allowed',
                    opacity: chatMessage.trim().length > 0 ? 1 : 0.8,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    transition: 'all 0.2s ease',
                    padding: 0,
                    lineHeight: 0,
                    pointerEvents: 'auto',
                    position: 'relative',
                    zIndex: 10
                  }}
                  onMouseEnter={(e) => {
                    if (chatMessage.trim().length > 0) {
                      e.currentTarget.style.backgroundColor = '#22c55e';
                      e.currentTarget.style.borderColor = '#22c55e';
                      e.currentTarget.style.color = '#ffffff';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (chatMessage.trim().length > 0) {
                      e.currentTarget.style.backgroundColor = '#ffffff';
                      e.currentTarget.style.borderColor = '#c0c0c0';
                      e.currentTarget.style.color = '#808080';
                    }
                  }}
                  >
                    <FaPaperPlane size={14} style={{ margin: 0, padding: 0 }} />
                  </button>
                  ) : (
                    <button
                    onClick={() => {
                      if (abortController) {
                        abortController.abort();
                        setIsLoadingChat(false);
                        setAbortController(null);
                      }
                    }}
                    style={{
                      width: '28px',
                      height: '28px',
                      borderRadius: '50%',
                      border: '1px solid #c0c0c0',
                      backgroundColor: '#ffffff',
                      color: '#ef4444',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      transition: 'all 0.2s ease',
                      padding: 0,
                      lineHeight: 0,
                      pointerEvents: 'auto',
                      position: 'relative',
                      zIndex: 10
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.backgroundColor = '#ef4444';
                      e.currentTarget.style.borderColor = '#ef4444';
                      e.currentTarget.style.color = '#ffffff';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.backgroundColor = '#ffffff';
                      e.currentTarget.style.borderColor = '#c0c0c0';
                      e.currentTarget.style.color = '#ef4444';
                    }}
                  >
                    <FaStop size={14} style={{ margin: 0, padding: 0 }} />
                  </button>
                  )}
                </div>
              </div>
            </div>
          </div>
      </div>
    </>
  );
}
