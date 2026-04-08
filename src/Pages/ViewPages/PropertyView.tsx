import React, { useState, useEffect, useRef } from "react";
import { useParams, Link } from "react-router-dom";
import "./view-page.css";
import ElectricalDevicesList from "../../Components/ElectricalDevicesList";
import { getAuthHeaders, getAuthToken } from "../../utils/auth";
import { useNotification } from "../../contexts/NotificationContext";
import PageTitle from "../../Components/PageTitle";
import { api } from "../../api";
import { getApiUrl } from "../../utils/apiConfig";
import ReactQuill from "react-quill";
import "react-quill/dist/quill.snow.css";
import { FaTrash, FaGripVertical } from "react-icons/fa";

const PropertyView = ()=>{
    const { id } = useParams<{ id: string }>();
    const { showNotification } = useNotification();
    const [property, setProperty] = useState<{ property_name: string } | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const devicesListRef = useRef<{ save: () => Promise<void> }>(null);
    
    // Electricity Balance Modal State
    const [showBalanceModal, setShowBalanceModal] = useState(false);
    const [balanceData, setBalanceData] = useState<Array<{ load_type: string; total_consumption_kwh: number; percentage: number }>>([]);
    const [balanceAnalysis, setBalanceAnalysis] = useState<string | null>(null);
    const [newBalanceData, setNewBalanceData] = useState<Array<{ load_type: string; total_consumption_kwh: number; percentage: number }> | null>(null);
    const [newBalanceAnalysis, setNewBalanceAnalysis] = useState<string | null>(null);
    const [analyzing, setAnalyzing] = useState(false);
    const [storing, setStoring] = useState(false);
    const [editingBalanceAnalysis, setEditingBalanceAnalysis] = useState<string>("");
    const [isBalanceAnalysisFocused, setIsBalanceAnalysisFocused] = useState(false);
    const [savingBalanceAnalysis, setSavingBalanceAnalysis] = useState(false);

    // Energy Balance Modal State
    const [showEnergyBalanceModal, setShowEnergyBalanceModal] = useState(false);
    const [energySources, setEnergySources] = useState<Array<{ id: number; name: string; unit: string; type?: string; unit_cost?: number }>>([]);
    const [energyBalanceValues, setEnergyBalanceValues] = useState<Record<number, string>>({});
    const [powerGeneratedValues, setPowerGeneratedValues] = useState<Record<number, string>>({});
    const [electricityFromBills, setElectricityFromBills] = useState<number | null>(null);
    const [loadingEnergySources, setLoadingEnergySources] = useState(false);
    const [savingEnergyBalance, setSavingEnergyBalance] = useState(false);
    
    // Energy Balance Analysis State
    const [analysisContent, setAnalysisContent] = useState<string>("");
    const [savingAnalysis, setSavingAnalysis] = useState(false);
    const [generatingAiAnalysis, setGeneratingAiAnalysis] = useState(false);
    const [aiAnalysisResponse, setAiAnalysisResponse] = useState<string>("");
    const [showAiAnalysisResponse, setShowAiAnalysisResponse] = useState(false);

    // General Saving Recommendations Modal State
    const [showGeneralRecommendationsModal, setShowGeneralRecommendationsModal] = useState(false);
    const [generatingRecommendations, setGeneratingRecommendations] = useState(false);
    const [recommendations, setRecommendations] = useState<string[]>([]);
    const [originalRecommendations, setOriginalRecommendations] = useState<string[]>([]);
    const [selectedRecommendations, setSelectedRecommendations] = useState<boolean[]>([]);
    const [originalSelectedStatus, setOriginalSelectedStatus] = useState<boolean[]>([]);
    const [deletedRecommendations, setDeletedRecommendations] = useState<boolean[]>([]);
    const [savingRecommendations, setSavingRecommendations] = useState(false);
    const [savedRecommendations, setSavedRecommendations] = useState<string[]>([]);
    const [showOriginalTooltip, setShowOriginalTooltip] = useState<number | null>(null);
    const [isNewRecommendation, setIsNewRecommendation] = useState<boolean[]>([]);
    const [isUserAdded, setIsUserAdded] = useState<boolean[]>([]);
    const [activeFilter, setActiveFilter] = useState<'all' | 'selected' | 'unselected' | 'edited' | 'saved' | 'deleted' | 'user_added'>('all');
    const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
    const [recommendationOrder, setRecommendationOrder] = useState<number[]>([]);

    // Energy Saving Opportunities Modal State
    type EnergySavingRow = {
        id: string;
        description: string;
        implementationCost: number;
        savingKwhPerYear: number;
        savingNisPerYear: number;
    };
    const [showEnergySavingModal, setShowEnergySavingModal] = useState(false);
    const [energySavingRows, setEnergySavingRows] = useState<EnergySavingRow[]>([]);
    const [loadingEnergySaving, setLoadingEnergySaving] = useState(false);
    const [savingEnergySaving, setSavingEnergySaving] = useState(false);
    const nextRowIdRef = useRef(0);

    useEffect(() => {
        if (!id) return;
        
        setLoading(true);
        setError(null);
        
        fetch(`${getApiUrl()}/properties/${id}`, {
            method: "GET",
            headers: getAuthHeaders(),
        })
            .then(response => {
                if (!response.ok) {
                    throw new Error("Network response was not ok");
                }
                return response.json();
            })
            .then(data => {
                setProperty(data);
            })
            .catch(err => {
                setError(err?.message ?? "Failed to load property");
            })
            .finally(() => {
                setLoading(false);
            });
    }, [id]);

    const handleSave = async () => {
        if (!devicesListRef.current) {
            showNotification("Devices list is not ready", 'error');
            return;
        }
        
        setSaving(true);
        try {
            await devicesListRef.current.save();
            showNotification("Devices saved successfully!", 'success');
            // Reload balance if modal is open
            if (showBalanceModal) {
                loadBalance();
            }
        } catch (error) {
            console.error("Error saving devices:", error);
        } finally {
            setSaving(false);
        }
    };

    const loadBalance = async () => {
        if (!id) return;

        try {
            const response = await api.get(`/electricity-balance/${id}`);
            if (response.data.balance) {
                setBalanceData(response.data.balance);
            }
            const analysisText = response.data.analysis || "";
            setBalanceAnalysis(analysisText);
            setEditingBalanceAnalysis(analysisText);
        } catch (err: any) {
            console.error("Error loading electricity balance:", err);
            // If no balance exists yet, that's okay
            setBalanceData([]);
            setBalanceAnalysis(null);
            setEditingBalanceAnalysis("");
        }
    };

    const handleBalanceAnalysisChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        setEditingBalanceAnalysis(e.target.value);
    };

    const handleBalanceAnalysisBlur = () => {
        setIsBalanceAnalysisFocused(false);
    };

    const handleSaveBalanceAnalysis = async () => {
        if (!id || !balanceAnalysis || balanceAnalysis.trim() === "") return;
        
        setSavingBalanceAnalysis(true);
        try {
            await api.post(`/electricity-balance/store`, {
                property_id: parseInt(id),
                balance: balanceData,
                analysis: editingBalanceAnalysis,
            });
            setBalanceAnalysis(editingBalanceAnalysis);
            showNotification("Analysis updated successfully!", 'success');
        } catch (err: any) {
            showNotification(err?.message ?? "Failed to save analysis", 'error');
            // Revert to original on error
            setEditingBalanceAnalysis(balanceAnalysis);
        } finally {
            setSavingBalanceAnalysis(false);
        }
    };

    const handleDiscardBalanceAnalysis = () => {
        if (balanceAnalysis) {
            setEditingBalanceAnalysis(balanceAnalysis);
        }
    };

    const handleOpenBalanceModal = () => {
        setShowBalanceModal(true);
        loadBalance();
    };

    const handleCloseBalanceModal = () => {
        setShowBalanceModal(false);
        setNewBalanceData(null);
        setNewBalanceAnalysis(null);
    };

    const handleRefreshBalance = async () => {
        if (!id) return;

        setAnalyzing(true);
        setNewBalanceData(null);
        setNewBalanceAnalysis(null);
        try {
            const response = await api.post(`/electricity-balance/analyze`, {
                property_id: parseInt(id),
            });

            setNewBalanceData(response.data.balance);
            setNewBalanceAnalysis(response.data.analysis);
        } catch (err: any) {
            const errorMessage = err.response?.data?.error || err.message || "Failed to generate electricity balance";
            showNotification(errorMessage, 'error');
        } finally {
            setAnalyzing(false);
        }
    };

    const handleConfirmBalance = async () => {
        if (!id || !newBalanceData || !newBalanceAnalysis) return;

        setStoring(true);
        try {
            await api.post(`/electricity-balance/store`, {
                property_id: parseInt(id),
                balance: newBalanceData,
                analysis: newBalanceAnalysis,
            });

            setBalanceData(newBalanceData);
            setBalanceAnalysis(newBalanceAnalysis);
            setEditingBalanceAnalysis(newBalanceAnalysis);
            setNewBalanceData(null);
            setNewBalanceAnalysis(null);
            showNotification("Electricity balance updated successfully!", 'success');
        } catch (err: any) {
            showNotification(err?.message ?? "Failed to store electricity balance", 'error');
        } finally {
            setStoring(false);
        }
    };

    const handleDiscardBalance = () => {
        setNewBalanceData(null);
        setNewBalanceAnalysis(null);
    };

    // Energy Balance handlers
    const handleOpenEnergyBalanceModal = async () => {
        if (!id) return;
        setShowEnergyBalanceModal(true);
        setLoadingEnergySources(true);
        
        try {
            // Load energy sources from tariffs
            const sourcesResponse = await api.get(`/energy-balance/${id}/sources`);
            setEnergySources(sourcesResponse.data.sources || []);
            setElectricityFromBills(sourcesResponse.data.electricity_from_bills || null);
            
            // Load existing energy balance values
            const balanceResponse = await api.get(`/energy-balance/${id}`);
            const existingBalance = balanceResponse.data.balance || [];
            const valuesMap: Record<number, string> = {};
            const powerGeneratedMap: Record<number, string> = {};
            existingBalance.forEach((item: { source_id: number; value: number | null; power_generated: number | null }) => {
                if (item.value !== null) {
                    valuesMap[item.source_id] = item.value.toString();
                }
                if (item.power_generated !== null) {
                    powerGeneratedMap[item.source_id] = item.power_generated.toString();
                }
            });
            
            // Set electricity value from bills if available (use value from sources response)
            if (sourcesResponse.data.electricity_from_bills !== null && sourcesResponse.data.electricity_from_bills !== undefined) {
                const electricitySource = sourcesResponse.data.sources?.find((s: { type: string }) => s.type === 'electricity');
                if (electricitySource) {
                    valuesMap[electricitySource.id] = sourcesResponse.data.electricity_from_bills.toString();
                }
            }
            
            setEnergyBalanceValues(valuesMap);
            setPowerGeneratedValues(powerGeneratedMap);
            
            // Load existing analysis
            try {
                const analysisResponse = await api.get(`/energy-balance/${id}/analysis`);
                setAnalysisContent(analysisResponse.data.analysis || "");
            } catch (err: any) {
                // Analysis might not exist yet, that's okay
                setAnalysisContent("");
            }
        } catch (err: any) {
            showNotification(err?.message ?? "Failed to load energy sources", 'error');
        } finally {
            setLoadingEnergySources(false);
        }
    };

    const handleEnergyBalanceValueChange = (sourceId: number, value: string) => {
        // Only allow numbers and decimal point
        const numericValue = value.replace(/[^0-9.]/g, '');
        setEnergyBalanceValues(prev => ({
            ...prev,
            [sourceId]: numericValue
        }));
    };

    const handlePowerGeneratedValueChange = (sourceId: number, value: string) => {
        // Only allow numbers and decimal point
        const numericValue = value.replace(/[^0-9.]/g, '');
        setPowerGeneratedValues(prev => ({
            ...prev,
            [sourceId]: numericValue
        }));
    };

    const handleSaveEnergyBalance = async () => {
        if (!id) return;
        
        setSavingEnergyBalance(true);
        try {
            // Exclude electricity sources from manual saving (they come from bills)
            const balanceData = energySources
                .filter(source => source.type !== 'electricity')
                .map(source => ({
                    source_id: source.id,
                    value: energyBalanceValues[source.id] ? parseFloat(energyBalanceValues[source.id]) : null,
                    power_generated: powerGeneratedValues[source.id] ? parseFloat(powerGeneratedValues[source.id]) : null
                }));

            await api.post(`/energy-balance/${id}`, { balance: balanceData });
            showNotification("Energy balance saved successfully!", 'success');
            setShowEnergyBalanceModal(false);
        } catch (err: any) {
            showNotification(err?.message ?? "Failed to save energy balance", 'error');
        } finally {
            setSavingEnergyBalance(false);
        }
    };

    const handleGenerateAiAnalysis = async () => {
        if (!id) return;
        
        setGeneratingAiAnalysis(true);
        setShowAiAnalysisResponse(false);
        setAiAnalysisResponse("");
        
        try {
            // Get the prompt and report_id from backend
            const promptResponse = await api.post(`/energy-balance/${id}/generate-analysis`);
            const { prompt, report_id } = promptResponse.data;
            
            // Call chat API with the prompt
            const apiUrl = getApiUrl();
            const token = getAuthToken();
            
            const response = await fetch(`${apiUrl}/chat`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': token ? `Bearer ${token}` : '',
                    'Accept': 'text/event-stream',
                },
                body: JSON.stringify({
                    message: prompt,
                    report_id: report_id,
                    settings: {}
                }),
            });

            if (!response.ok) {
                throw new Error('Failed to get AI response');
            }

            const reader = response.body?.getReader();
            const decoder = new TextDecoder();
            
            let aiText = '';

            if (reader) {
                let buffer = '';
                
                while (true) {
                    const { done, value } = await reader.read();
                    
                    if (done) break;
                    
                    const chunk = decoder.decode(value, { stream: true });
                    buffer += chunk;
                    
                    const lines = buffer.split('\n');
                    buffer = lines.pop() || '';
                    
                    for (const line of lines) {
                        if (line.startsWith('data: ')) {
                            const data = line.slice(6);
                            if (data === '[DONE]') continue;
                            
                            try {
                                const json = JSON.parse(data);
                                if (json.content) {
                                    aiText += json.content;
                                    setAiAnalysisResponse(aiText);
                                }
                            } catch (e) {
                                // Skip invalid JSON
                            }
                        }
                    }
                }
            }
            
            setShowAiAnalysisResponse(true);
        } catch (err: any) {
            showNotification(err?.message ?? "Failed to generate AI analysis", 'error');
        } finally {
            setGeneratingAiAnalysis(false);
        }
    };

    const handleApplyAiAnalysis = () => {
        setAnalysisContent(aiAnalysisResponse);
        setShowAiAnalysisResponse(false);
        setAiAnalysisResponse("");
    };

    const handleDiscardAiAnalysis = () => {
        setShowAiAnalysisResponse(false);
        setAiAnalysisResponse("");
    };

    const handleSaveAnalysis = async () => {
        if (!id) return;
        
        setSavingAnalysis(true);
        try {
            await api.post(`/energy-balance/${id}/analysis`, { analysis: analysisContent });
            showNotification("Analysis saved successfully!", 'success');
        } catch (err: any) {
            showNotification(err?.message ?? "Failed to save analysis", 'error');
        } finally {
            setSavingAnalysis(false);
        }
    };

    // General Saving Recommendations handlers
    const handleOpenGeneralRecommendationsModal = async () => {
        setShowGeneralRecommendationsModal(true);
        // Load saved recommendations if they exist
        if (id) {
            try {
                const response = await api.get(`/properties/${id}/general-recommendations`);
                if (response.data.recommendations && response.data.recommendations.length > 0) {
                    const savedRecs = response.data.recommendations;
                    const savedStatus = response.data.selected_status || new Array(savedRecs.length).fill(true);
                    const savedOrder = response.data.order || Array.from({ length: savedRecs.length }, (_, i) => i);
                    setSavedRecommendations(savedRecs);
                    setRecommendations(savedRecs);
                    setOriginalRecommendations([...savedRecs]);
                    setSelectedRecommendations([...savedStatus]);
                    setOriginalSelectedStatus([...savedStatus]);
                    setDeletedRecommendations(new Array(savedRecs.length).fill(false));
                    setIsNewRecommendation(new Array(savedRecs.length).fill(false));
                    setIsUserAdded(new Array(savedRecs.length).fill(false));
                    setRecommendationOrder(savedOrder);
                } else {
                    setSavedRecommendations([]);
                    setRecommendations([]);
                    setOriginalRecommendations([]);
                    setSelectedRecommendations([]);
                    setOriginalSelectedStatus([]);
                    setDeletedRecommendations([]);
                    setIsNewRecommendation([]);
                }
            } catch (err: any) {
                // No saved recommendations yet, that's okay
                setSavedRecommendations([]);
                setRecommendations([]);
                setOriginalRecommendations([]);
                setSelectedRecommendations([]);
                setOriginalSelectedStatus([]);
                setDeletedRecommendations([]);
                setIsNewRecommendation([]);
                setRecommendationOrder([]);
            }
        }
    };

    const handleCloseGeneralRecommendationsModal = () => {
        setShowGeneralRecommendationsModal(false);
        // Discard unsaved recommendations
        setRecommendations([]);
        setOriginalRecommendations([]);
        setSelectedRecommendations([]);
        setOriginalSelectedStatus([]);
        setDeletedRecommendations([]);
        setIsNewRecommendation([]);
        setIsUserAdded([]);
        setRecommendationOrder([]);
        setActiveFilter('all');
        setGeneratingRecommendations(false);
        setShowOriginalTooltip(null);
    };

    // Energy Saving Opportunities handlers
    const loadEnergySavingOpportunities = async () => {
        if (!id) return;
        setLoadingEnergySaving(true);
        try {
            const response = await api.get(`/properties/${id}/energy-saving-opportunities`);
            const list = response.data?.opportunities ?? [];
            setEnergySavingRows(list.map((r: { id: string; description: string; implementation_cost: number; saving_kwh_per_year: number; saving_nis_per_year: number }) => ({
                id: String(r.id),
                description: r.description || "",
                implementationCost: Number(r.implementation_cost) || 0,
                savingKwhPerYear: Number(r.saving_kwh_per_year) || 0,
                savingNisPerYear: Number(r.saving_nis_per_year) || 0,
            })));
        } catch (err: any) {
            showNotification(err?.response?.data?.error ?? err?.message ?? "Failed to load opportunities", "error");
            setEnergySavingRows([]);
        } finally {
            setLoadingEnergySaving(false);
        }
    };

    const handleOpenEnergySavingModal = async () => {
        setShowEnergySavingModal(true);
        await loadEnergySavingOpportunities();
    };

    const handleCloseEnergySavingModal = () => {
        setShowEnergySavingModal(false);
    };

    const handleSaveEnergySavingOpportunities = async () => {
        if (!id) return;
        setSavingEnergySaving(true);
        try {
            const payload = {
                opportunities: energySavingRows.map(r => ({
                    description: r.description,
                    implementation_cost: r.implementationCost,
                    saving_kwh_per_year: r.savingKwhPerYear,
                    saving_nis_per_year: r.savingNisPerYear,
                })),
            };
            const response = await api.post(`/properties/${id}/energy-saving-opportunities`, payload);
            const list = response.data?.opportunities ?? [];
            setEnergySavingRows(list.map((r: { id: string; description: string; implementation_cost: number; saving_kwh_per_year: number; saving_nis_per_year: number }) => ({
                id: String(r.id),
                description: r.description || "",
                implementationCost: Number(r.implementation_cost) || 0,
                savingKwhPerYear: Number(r.saving_kwh_per_year) || 0,
                savingNisPerYear: Number(r.saving_nis_per_year) || 0,
            })));
            showNotification("Energy saving opportunities saved.", "success");
        } catch (err: any) {
            showNotification(err?.response?.data?.error ?? err?.message ?? "Failed to save", "error");
        } finally {
            setSavingEnergySaving(false);
        }
    };

    const addEnergySavingRow = () => {
        setEnergySavingRows(prev => [...prev, {
            id: `row-${++nextRowIdRef.current}`,
            description: "",
            implementationCost: 0,
            savingKwhPerYear: 0,
            savingNisPerYear: 0,
        }]);
    };

    const deleteEnergySavingRow = (rowId: string) => {
        setEnergySavingRows(prev => prev.filter(r => r.id !== rowId));
    };

    const updateEnergySavingRow = (rowId: string, field: keyof Omit<EnergySavingRow, 'id'>, value: string | number) => {
        setEnergySavingRows(prev => prev.map(r => {
            if (r.id !== rowId) return r;
            const numVal = typeof value === 'string' ? (value === '' ? 0 : parseFloat(value) || 0) : value;
            if (field === 'description') return { ...r, description: String(value) };
            return { ...r, [field]: numVal };
        }));
    };

    const handleGenerateRecommendations = async () => {
        if (!id) return;

        setGeneratingRecommendations(true);
        // Don't clear recommendations - keep saved ones visible
        // Only clear if there are no saved recommendations
        if (savedRecommendations.length === 0) {
            setRecommendations([]);
            setSelectedRecommendations([]);
        }

        try {
            const apiUrl = getApiUrl();
            const token = getAuthToken();

            const response = await fetch(`${apiUrl}/properties/${id}/general-recommendations/generate`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': token ? `Bearer ${token}` : '',
                    'Accept': 'text/event-stream',
                },
                body: JSON.stringify({
                    existing_recommendations: savedRecommendations || []
                }),
            });

            if (!response.ok) {
                throw new Error('Failed to generate recommendations');
            }

            const reader = response.body?.getReader();
            const decoder = new TextDecoder();
            
            let recommendationsText = '';

            if (reader) {
                let buffer = '';
                
                while (true) {
                    const { done, value } = await reader.read();
                    
                    if (done) break;
                    
                    const chunk = decoder.decode(value, { stream: true });
                    buffer += chunk;
                    
                    const lines = buffer.split('\n');
                    buffer = lines.pop() || '';
                    
                    for (const line of lines) {
                        if (line.startsWith('data: ')) {
                            const data = line.slice(6);
                            if (data === '[DONE]') continue;
                            
                            try {
                                const json = JSON.parse(data);
                                if (json.content) {
                                    recommendationsText += json.content;
                                }
                            } catch (e) {
                                // Skip invalid JSON
                            }
                        }
                    }
                }
            }

            // Parse recommendations text into array
            // Split by double newlines or numbered/bulleted items
            let recommendationsList: string[] = [];
            
            // Try splitting by double newlines first (for detailed recommendations)
            const doubleNewlineSplit = recommendationsText.split(/\n\s*\n/).filter(item => item.trim().length > 0);
            
            if (doubleNewlineSplit.length > 1) {
                // Multiple recommendations separated by blank lines
                recommendationsList = doubleNewlineSplit.map(item => {
                    // Remove list markers and clean up
                    return item.replace(/^[\d\s\-•·▪▫◦‣⁃]\s*/, '').trim().replace(/\n/g, ' ').trim();
                }).filter(item => item.length > 0);
            } else {
                // Single recommendation or split by single newlines with markers
                const lines = recommendationsText.split('\n').map(line => line.trim()).filter(line => line.length > 0);
                
                // Group lines that belong together (lines without markers are continuations)
                let currentRec = '';
                for (const line of lines) {
                    const cleaned = line.replace(/^[\d\s\-•·▪▫◦‣⁃]\s*/, '').trim();
                    if (cleaned.length === 0) continue;
                    
                    // If line starts with a marker, start a new recommendation
                    if (/^[\d\s\-•·▪▫◦‣⁃]/.test(line)) {
                        if (currentRec) {
                            recommendationsList.push(currentRec.trim());
                        }
                        currentRec = cleaned;
                    } else {
                        // Continuation of previous recommendation
                        currentRec += (currentRec ? ' ' : '') + cleaned;
                    }
                }
                if (currentRec) {
                    recommendationsList.push(currentRec.trim());
                }
            }

            // Append new recommendations to existing saved ones
            const allRecommendations = [...savedRecommendations, ...recommendationsList];
            const allSelected = [
                ...savedRecommendations.map((_, idx) => selectedRecommendations[idx] || false),
                ...new Array(recommendationsList.length).fill(true)
            ];
            const allOriginalSelected = [
                ...savedRecommendations.map((_, idx) => originalSelectedStatus[idx] || false),
                ...new Array(recommendationsList.length).fill(true)
            ];
            const allDeleted = [
                ...savedRecommendations.map(() => false),
                ...new Array(recommendationsList.length).fill(false)
            ];
            const allIsNew = [
                ...savedRecommendations.map(() => false),
                ...new Array(recommendationsList.length).fill(true)
            ];
            const allIsUserAdded = [
                ...savedRecommendations.map(() => false),
                ...new Array(recommendationsList.length).fill(false) // AI-generated, not user-added
            ];
            const allOriginal = [
                ...savedRecommendations,
                ...recommendationsList
            ];
            
            setRecommendations(allRecommendations);
            setOriginalRecommendations(allOriginal);
            setSelectedRecommendations(allSelected);
            setOriginalSelectedStatus(allOriginalSelected);
            setDeletedRecommendations(allDeleted);
            setIsNewRecommendation(allIsNew);
            setIsUserAdded(allIsUserAdded);
            // Initialize order: saved recommendations first (in their saved order), then new ones
            const savedOrder = recommendationOrder.length === savedRecommendations.length 
                ? recommendationOrder 
                : Array.from({ length: savedRecommendations.length }, (_, i) => i);
            const newOrder = Array.from({ length: recommendationsList.length }, (_, i) => savedRecommendations.length + i);
            setRecommendationOrder([...savedOrder, ...newOrder]);
        } catch (err: any) {
            showNotification(err?.message ?? "Failed to generate recommendations", 'error');
        } finally {
            setGeneratingRecommendations(false);
        }
    };

    const handleToggleRecommendation = (index: number) => {
        const newSelected = [...selectedRecommendations];
        newSelected[index] = !newSelected[index];
        setSelectedRecommendations(newSelected);
    };

    const handleRecommendationChange = (index: number, value: string) => {
        const newRecommendations = [...recommendations];
        newRecommendations[index] = value;
        setRecommendations(newRecommendations);
    };

    const handleAddRecommendation = () => {
        const newIndex = recommendations.length;
        const newRecommendations = [...recommendations, ""];
        const newSelected = [...selectedRecommendations, true];
        const newOriginalSelected = [...originalSelectedStatus, true];
        const newDeleted = [...deletedRecommendations, false];
        const newIsNew = [...isNewRecommendation, true];
        const newIsUserAdded = [...isUserAdded, true];
        const newOriginal = [...originalRecommendations, ""];
        
        // Add to beginning of order (top of list)
        const currentOrder = recommendationOrder.length === recommendations.length 
            ? recommendationOrder 
            : recommendations.map((_, i) => i);
        const newOrder = [newIndex, ...currentOrder];
        
        setRecommendations(newRecommendations);
        setSelectedRecommendations(newSelected);
        setOriginalSelectedStatus(newOriginalSelected);
        setDeletedRecommendations(newDeleted);
        setIsNewRecommendation(newIsNew);
        setIsUserAdded(newIsUserAdded);
        setOriginalRecommendations(newOriginal);
        setRecommendationOrder(newOrder);
    };

    const handleResetRecommendation = (index: number) => {
        const newRecommendations = [...recommendations];
        newRecommendations[index] = originalRecommendations[index];
        setRecommendations(newRecommendations);
    };

    const isRecommendationEdited = (index: number): boolean => {
        return recommendations[index] !== originalRecommendations[index];
    };

    const handleDeleteRecommendation = (index: number) => {
        const newDeleted = [...deletedRecommendations];
        newDeleted[index] = true;
        setDeletedRecommendations(newDeleted);
        
        // Automatically unselect when deleted
        const newSelected = [...selectedRecommendations];
        newSelected[index] = false;
        setSelectedRecommendations(newSelected);
    };

    const handleUndeleteRecommendation = (index: number) => {
        const newDeleted = [...deletedRecommendations];
        newDeleted[index] = false;
        setDeletedRecommendations(newDeleted);
        
        // Restore original selected status
        const newSelected = [...selectedRecommendations];
        newSelected[index] = originalSelectedStatus[index];
        setSelectedRecommendations(newSelected);
    };

    const handleDragStart = (index: number) => {
        setDraggedIndex(index);
    };

    const handleDragOver = (e: React.DragEvent, targetIndex: number) => {
        e.preventDefault();
    };

    const handleDrop = (e: React.DragEvent, targetIndex: number) => {
        e.preventDefault();
        if (draggedIndex === null || draggedIndex === targetIndex) {
            setDraggedIndex(null);
            return;
        }

        // Get current order (use order array or create sequential if empty)
        const currentOrder = recommendationOrder.length === recommendations.length 
            ? [...recommendationOrder] 
            : recommendations.map((_, i) => i);
        
        // Build the filtered list to get the actual original indices being displayed
        const filteredItems = currentOrder
            .map((originalIndex) => {
                if (originalIndex >= recommendations.length) return null;
                const isDeleted = deletedRecommendations[originalIndex];
                const isSelected = selectedRecommendations[originalIndex];
                const isEdited = isRecommendationEdited(originalIndex);
                const isNew = isNewRecommendation[originalIndex];
                
                let shouldInclude = true;
                const isUserAddedItem = isUserAdded[originalIndex];
                switch (activeFilter) {
                    case 'selected':
                        shouldInclude = isSelected && !isDeleted;
                        break;
                    case 'unselected':
                        shouldInclude = !isSelected && !isDeleted;
                        break;
                    case 'edited':
                        shouldInclude = isEdited && !isDeleted && !isUserAddedItem;
                        break;
                    case 'saved':
                        shouldInclude = !isNew && !isDeleted;
                        break;
                    case 'deleted':
                        shouldInclude = isDeleted;
                        break;
                    case 'user_added':
                        shouldInclude = isUserAddedItem && !isDeleted;
                        break;
                    case 'all':
                    default:
                        shouldInclude = true;
                }
                
                return shouldInclude ? originalIndex : null;
            })
            .filter((item): item is number => item !== null);

        if (draggedIndex >= filteredItems.length || targetIndex >= filteredItems.length) {
            setDraggedIndex(null);
            return;
        }

        const draggedOriginalIndex = filteredItems[draggedIndex];
        const targetOriginalIndex = filteredItems[targetIndex];

        // Find positions in the full order array
        const draggedPosInFull = currentOrder.indexOf(draggedOriginalIndex);
        const targetPosInFull = currentOrder.indexOf(targetOriginalIndex);

        if (draggedPosInFull === -1 || targetPosInFull === -1) {
            setDraggedIndex(null);
            return;
        }

        // Reorder the full order array
        const newOrder = [...currentOrder];
        newOrder.splice(draggedPosInFull, 1);
        newOrder.splice(targetPosInFull, 0, draggedOriginalIndex);
        setRecommendationOrder(newOrder);
        setDraggedIndex(null);
    };

    const handleDragEnd = () => {
        setDraggedIndex(null);
    };

    const handleSaveRecommendations = async () => {
        if (!id) return;

        // Filter out deleted recommendations
        const recommendationsToSave = recommendations
            .map((rec, index) => deletedRecommendations[index] ? null : rec)
            .filter(rec => rec !== null && rec.trim().length > 0) as string[];
        
        const selectedStatusToSave = selectedRecommendations
            .map((selected, index) => deletedRecommendations[index] ? null : selected)
            .filter(status => status !== null) as boolean[];

        // Get order for non-deleted recommendations
        // First, get the order array (or create sequential if empty)
        const currentOrder = recommendationOrder.length === recommendations.length 
            ? recommendationOrder 
            : recommendations.map((_, i) => i);
        
        // Filter out deleted items and map to new indices
        const orderToSave: number[] = [];
        const indexMap: { [oldIndex: number]: number } = {};
        let newIndex = 0;
        
        // Create mapping from old index to new index (excluding deleted)
        recommendations.forEach((_, oldIndex) => {
            if (!deletedRecommendations[oldIndex]) {
                indexMap[oldIndex] = newIndex;
                newIndex++;
            }
        });
        
        // Build order array with new indices, preserving order
        currentOrder.forEach((oldIndex) => {
            if (!deletedRecommendations[oldIndex] && indexMap[oldIndex] !== undefined) {
                orderToSave.push(indexMap[oldIndex]);
            }
        });

        if (recommendationsToSave.length === 0) {
            showNotification("Please select at least one recommendation to save", 'warning');
            return;
        }

        setSavingRecommendations(true);
        try {
            await api.post(`/properties/${id}/general-recommendations`, {
                recommendations: recommendationsToSave,
                selected_status: selectedStatusToSave,
                order: orderToSave
            });
            setSavedRecommendations(recommendationsToSave);
            // Update original states to match saved state
            setOriginalRecommendations([...recommendationsToSave]);
            setOriginalSelectedStatus([...selectedStatusToSave]);
            // Remove deleted items from arrays
            const filteredRecommendations = recommendations.filter((_, index) => !deletedRecommendations[index]);
            const filteredSelected = selectedRecommendations.filter((_, index) => !deletedRecommendations[index]);
            const filteredDeleted = deletedRecommendations.filter((_, index) => !deletedRecommendations[index]);
            // Mark all saved recommendations as not new
            const filteredIsNew = isNewRecommendation
                .filter((_, index) => !deletedRecommendations[index])
                .map(() => false);
            const filteredIsUserAdded = isUserAdded
                .filter((_, index) => !deletedRecommendations[index]);
            // Update order to match filtered arrays
            const indexMap: { [oldIndex: number]: number } = {};
            let newIndex = 0;
            recommendations.forEach((_, oldIndex) => {
                if (!deletedRecommendations[oldIndex]) {
                    indexMap[oldIndex] = newIndex;
                    newIndex++;
                }
            });
            
            // Get current order before filtering
            const currentOrder = recommendationOrder.length === recommendations.length 
                ? recommendationOrder 
                : recommendations.map((_, i) => i);
            
            const filteredOrder = currentOrder
                .filter((oldIndex) => !deletedRecommendations[oldIndex])
                .map((oldIndex) => indexMap[oldIndex]);
            
            setRecommendations(filteredRecommendations);
            setSelectedRecommendations(filteredSelected);
            setDeletedRecommendations(filteredDeleted);
            setIsNewRecommendation(filteredIsNew);
            setIsUserAdded(filteredIsUserAdded);
            setRecommendationOrder(filteredOrder);
            showNotification("Recommendations saved successfully!", 'success');
            setShowGeneralRecommendationsModal(false);
        } catch (err: any) {
            showNotification(err?.message ?? "Failed to save recommendations", 'error');
        } finally {
            setSavingRecommendations(false);
        }
    };

    if (loading) return <div className="page view-page"><p>Loading…</p></div>;
    if (error) return <div className="page view-page"><p className="text-red-600">{error}</p></div>;
    if (!property) return <div className="page view-page"><p>Property not found.</p></div>;
    
    return (
        <div className="page view-page">
            <PageTitle title={`Property - ${property.property_name}`} />
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
                <h2>{property.property_name}</h2>
                <div style={{ display: "flex", gap: "10px" }}>
                    <button
                        onClick={handleOpenEnergyBalanceModal}
                        style={{
                            padding: "10px 20px",
                            backgroundColor: "#6c757d",
                            color: "white",
                            border: "none",
                            borderRadius: "4px",
                            fontSize: "16px",
                            cursor: "pointer",
                        }}
                    >
                        Energy Balance
                    </button>
                    <button
                        onClick={handleOpenBalanceModal}
                        style={{
                            padding: "10px 20px",
                            backgroundColor: "#228B22",
                            color: "white",
                            border: "none",
                            borderRadius: "4px",
                            fontSize: "16px",
                            cursor: "pointer",
                        }}
                    >
                        View Electricity Balance
                    </button>
                    <button
                        onClick={handleOpenGeneralRecommendationsModal}
                        style={{
                            padding: "10px 20px",
                            backgroundColor: "#ff9800",
                            color: "white",
                            border: "none",
                            borderRadius: "4px",
                            fontSize: "16px",
                            cursor: "pointer",
                        }}
                    >
                        General Saving Recommendations
                    </button>
                    <button
                        onClick={handleOpenEnergySavingModal}
                        style={{
                            padding: "10px 20px",
                            backgroundColor: "#2e7d32",
                            color: "white",
                            border: "none",
                            borderRadius: "4px",
                            fontSize: "16px",
                            cursor: "pointer",
                        }}
                    >
                        Energy Saving Opportunities
                    </button>
                    <Link
                        to={`/properties/view/${id}/ebills`}
                        style={{
                            padding: "10px 20px",
                            backgroundColor: "#17a2b8",
                            color: "white",
                            textDecoration: "none",
                            borderRadius: "4px",
                            fontSize: "16px",
                        }}
                    >
                        View Electricity Bills
                    </Link>
                </div>
            </div>
            <ElectricalDevicesList ref={devicesListRef} propertyId={id} />
            <div style={{ marginTop: "20px", padding: "20px", textAlign: "center" }}>
                <button 
                    onClick={handleSave} 
                    disabled={saving}
                    style={{
                        padding: "10px 30px",
                        fontSize: "16px",
                        backgroundColor: saving ? "#ccc" : "#4CAF50",
                        color: "white",
                        border: "none",
                        borderRadius: "4px",
                        cursor: saving ? "not-allowed" : "pointer"
                    }}
                >
                    {saving ? "Saving..." : "Save Devices"}
                </button>
            </div>

            {/* Electricity Balance Modal */}
            {showBalanceModal && (
                <div
                    style={{
                        position: "fixed",
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        backgroundColor: "rgba(0, 0, 0, 0.5)",
                        display: "flex",
                        justifyContent: "center",
                        alignItems: "center",
                        zIndex: 1000,
                    }}
                    onClick={handleCloseBalanceModal}
                >
                    <div
                        style={{
                            backgroundColor: "white",
                            borderRadius: "8px",
                            padding: "30px",
                            maxWidth: "800px",
                            width: "90%",
                            maxHeight: "90vh",
                            overflowY: "auto",
                            position: "relative",
                        }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px", borderBottom: "1px solid #ddd", paddingBottom: "15px" }}>
                            <h2 style={{ margin: 0 }}>Electricity Balance</h2>
                            <button
                                onClick={handleCloseBalanceModal}
                                style={{
                                    background: "none",
                                    border: "none",
                                    fontSize: "24px",
                                    cursor: "pointer",
                                    color: "#666",
                                }}
                            >
                                ×
                            </button>
                        </div>

                        <div style={{ marginBottom: "20px", display: "flex", justifyContent: "flex-end" }}>
                            <button
                                onClick={handleRefreshBalance}
                                disabled={analyzing}
                                style={{
                                    padding: "8px 16px",
                                    backgroundColor: analyzing ? "#ccc" : "#007bff",
                                    color: "white",
                                    border: "none",
                                    borderRadius: "4px",
                                    cursor: analyzing ? "not-allowed" : "pointer",
                                    fontSize: "14px",
                                }}
                            >
                                {analyzing ? "Analyzing..." : "Refresh Analysis"}
                            </button>
                        </div>

                        {/* Display current balance table */}
                        {(balanceData.length > 0 || newBalanceData) && (
                            <div style={{ marginBottom: "30px" }}>
                                <h3 style={{ marginBottom: "15px" }}>Electricity Consumption Breakdown by Load Type</h3>
                                <table
                                    style={{
                                        width: "100%",
                                        borderCollapse: "collapse",
                                        border: "1px solid #000",
                                    }}
                                >
                                    <thead>
                                        <tr>
                                            <th
                                                style={{
                                                    backgroundColor: "#228B22",
                                                    color: "#ffffff",
                                                    padding: "12px",
                                                    border: "1px solid #000",
                                                    textAlign: "left",
                                                }}
                                            >
                                                Load Type
                                            </th>
                                            <th
                                                style={{
                                                    backgroundColor: "#228B22",
                                                    color: "#ffffff",
                                                    padding: "12px",
                                                    border: "1px solid #000",
                                                    textAlign: "right",
                                                }}
                                            >
                                                Total Consumption (kWh)
                                            </th>
                                            <th
                                                style={{
                                                    backgroundColor: "#228B22",
                                                    color: "#ffffff",
                                                    padding: "12px",
                                                    border: "1px solid #000",
                                                    textAlign: "right",
                                                }}
                                            >
                                                Percentage (%)
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {(newBalanceData || balanceData).map((row, index) => {
                                            const isTotal = row.load_type === "Total";
                                            return (
                                                <tr key={index}>
                                                    <td
                                                        style={{
                                                            backgroundColor: isTotal ? "#f0f0f0" : "white",
                                                            padding: "10px 12px",
                                                            border: "1px solid #000",
                                                            fontWeight: isTotal ? "bold" : "normal",
                                                        }}
                                                    >
                                                        {row.load_type}
                                                    </td>
                                                    <td
                                                        style={{
                                                            backgroundColor: isTotal ? "#f0f0f0" : "white",
                                                            padding: "10px 12px",
                                                            border: "1px solid #000",
                                                            textAlign: "right",
                                                            fontWeight: isTotal ? "bold" : "normal",
                                                        }}
                                                    >
                                                        {row.total_consumption_kwh.toLocaleString(undefined, {
                                                            minimumFractionDigits: 2,
                                                            maximumFractionDigits: 2,
                                                        })}
                                                    </td>
                                                    <td
                                                        style={{
                                                            backgroundColor: isTotal ? "#f0f0f0" : "white",
                                                            padding: "10px 12px",
                                                            border: "1px solid #000",
                                                            textAlign: "right",
                                                            fontWeight: isTotal ? "bold" : "normal",
                                                        }}
                                                    >
                                                        {row.percentage}%
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}

                        {/* Display current analysis */}
                        {balanceAnalysis && balanceAnalysis.trim() !== "" && !newBalanceAnalysis && (
                            <div style={{ marginBottom: "20px" }}>
                                <h4 style={{ marginTop: 0, marginBottom: "10px" }}>Analysis:</h4>
                                <textarea
                                    value={editingBalanceAnalysis}
                                    onChange={handleBalanceAnalysisChange}
                                    onFocus={() => setIsBalanceAnalysisFocused(true)}
                                    onBlur={handleBalanceAnalysisBlur}
                                    disabled={savingBalanceAnalysis}
                                    style={{
                                        width: "100%",
                                        minHeight: "100px",
                                        padding: "15px",
                                        lineHeight: "1.6",
                                        color: "#333",
                                        fontSize: "14px",
                                        fontFamily: "inherit",
                                        backgroundColor: "white",
                                        borderRadius: "4px",
                                        border: isBalanceAnalysisFocused ? "1px solid #007bff" : "none",
                                        boxShadow: isBalanceAnalysisFocused ? "0 0 0 0.2rem rgba(0, 123, 255, 0.25)" : "none",
                                        outline: "none",
                                        resize: "vertical",
                                        cursor: isBalanceAnalysisFocused ? "text" : "pointer",
                                        transition: "border 0.15s ease-in-out, box-shadow 0.15s ease-in-out",
                                    }}
                                    placeholder="Click to edit analysis..."
                                />
                                {editingBalanceAnalysis !== balanceAnalysis && (
                                    <div style={{ display: "flex", gap: "10px", marginTop: "10px" }}>
                                        <button
                                            onClick={handleSaveBalanceAnalysis}
                                            disabled={savingBalanceAnalysis}
                                            style={{
                                                padding: "8px 16px",
                                                backgroundColor: savingBalanceAnalysis ? "#ccc" : "#28a745",
                                                color: "white",
                                                border: "none",
                                                borderRadius: "4px",
                                                cursor: savingBalanceAnalysis ? "not-allowed" : "pointer",
                                                fontSize: "14px",
                                            }}
                                        >
                                            {savingBalanceAnalysis ? "Saving..." : "Save"}
                                        </button>
                                        <button
                                            onClick={handleDiscardBalanceAnalysis}
                                            disabled={savingBalanceAnalysis}
                                            style={{
                                                padding: "8px 16px",
                                                backgroundColor: "#6c757d",
                                                color: "white",
                                                border: "none",
                                                borderRadius: "4px",
                                                cursor: savingBalanceAnalysis ? "not-allowed" : "pointer",
                                                fontSize: "14px",
                                            }}
                                        >
                                            Discard
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Display new analysis preview */}
                        {newBalanceAnalysis && (
                            <div style={{ marginTop: "20px" }}>
                                <div style={{ padding: "15px", backgroundColor: "#e7f3ff", borderRadius: "4px", border: "1px solid #b3d9ff", marginBottom: "15px" }}>
                                    <h4 style={{ marginTop: 0, marginBottom: "10px", color: "#0066cc" }}>New Analysis Preview:</h4>
                                    <p style={{ margin: 0, lineHeight: "1.6", color: "#333" }}>{newBalanceAnalysis}</p>
                                </div>
                                <div style={{ display: "flex", gap: "10px" }}>
                                    <button
                                        onClick={handleConfirmBalance}
                                        disabled={storing}
                                        style={{
                                            padding: "8px 16px",
                                            backgroundColor: storing ? "#ccc" : "#28a745",
                                            color: "white",
                                            border: "none",
                                            borderRadius: "4px",
                                            cursor: storing ? "not-allowed" : "pointer",
                                            fontSize: "14px",
                                        }}
                                    >
                                        {storing ? "Saving..." : "Confirm & Save"}
                                    </button>
                                    <button
                                        onClick={handleDiscardBalance}
                                        disabled={storing}
                                        style={{
                                            padding: "8px 16px",
                                            backgroundColor: "#6c757d",
                                            color: "white",
                                            border: "none",
                                            borderRadius: "4px",
                                            cursor: storing ? "not-allowed" : "pointer",
                                            fontSize: "14px",
                                        }}
                                    >
                                        Discard
                                    </button>
                                </div>
                            </div>
                        )}

                        {!balanceData.length && !newBalanceData && (
                            <p style={{ color: "#666", fontStyle: "italic", textAlign: "center", padding: "20px" }}>
                                No electricity balance data available. Save devices first, then click "Refresh Analysis" to generate.
                            </p>
                        )}
                    </div>
                </div>
            )}

            {/* Energy Balance Modal */}
            {showEnergyBalanceModal && (
                <div
                    style={{
                        position: "fixed",
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        backgroundColor: "rgba(0, 0, 0, 0.5)",
                        display: "flex",
                        justifyContent: "center",
                        alignItems: "center",
                        zIndex: 1000,
                    }}
                    onClick={() => setShowEnergyBalanceModal(false)}
                >
                    <div
                        style={{
                            backgroundColor: "white",
                            borderRadius: "8px",
                            padding: "30px",
                            maxWidth: "600px",
                            width: "90%",
                            maxHeight: "90vh",
                            overflowY: "auto",
                            position: "relative",
                        }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px", borderBottom: "1px solid #ddd", paddingBottom: "15px" }}>
                            <h2 style={{ margin: 0 }}>Energy Balance</h2>
                            <button
                                onClick={() => setShowEnergyBalanceModal(false)}
                                style={{
                                    background: "none",
                                    border: "none",
                                    fontSize: "24px",
                                    cursor: "pointer",
                                    color: "#666",
                                }}
                            >
                                ×
                            </button>
                        </div>

                        {loadingEnergySources ? (
                            <p style={{ textAlign: "center", padding: "20px" }}>Loading energy sources...</p>
                        ) : energySources.length === 0 ? (
                            <p style={{ textAlign: "center", padding: "20px", color: "#666" }}>
                                No energy sources found. Please add tariffs to reports for this property first.
                            </p>
                        ) : (
                            <>
                                <div style={{ marginBottom: "20px" }}>
                                    {energySources.map((source) => {
                                        const isElectricity = source.type === 'electricity';
                                        const displayValue = isElectricity && electricityFromBills !== null 
                                            ? electricityFromBills.toString() 
                                            : (energyBalanceValues[source.id] || "");
                                        
                                        return (
                                            <div
                                                key={source.id}
                                                style={{
                                                    display: "flex",
                                                    alignItems: "center",
                                                    gap: "15px",
                                                    marginBottom: "15px",
                                                    padding: "10px",
                                                    border: "1px solid #ddd",
                                                    borderRadius: "4px",
                                                    backgroundColor: isElectricity ? "#f5f5f5" : "white",
                                                }}
                                            >
                                                <div style={{ flex: "1", fontWeight: "500" }}>
                                                    {source.name}
                                                    {isElectricity && (
                                                        <span style={{ fontSize: "12px", color: "#666", marginLeft: "8px", fontStyle: "italic" }}>
                                                            (from bills)
                                                        </span>
                                                    )}
                                                </div>
                                                <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                                                    <div style={{ display: "flex", alignItems: "center", gap: "5px" }}>
                                                        <input
                                                            type="text"
                                                            value={displayValue}
                                                            onChange={(e) => !isElectricity && handleEnergyBalanceValueChange(source.id, e.target.value)}
                                                            placeholder={isElectricity ? "Calculated from bills" : "Enter value"}
                                                            disabled={isElectricity}
                                                            readOnly={isElectricity}
                                                            style={{
                                                                width: "120px",
                                                                padding: "8px",
                                                                border: "1px solid #ccc",
                                                                borderRadius: "4px",
                                                                fontSize: "14px",
                                                                backgroundColor: isElectricity ? "#e9ecef" : "white",
                                                                cursor: isElectricity ? "not-allowed" : "text",
                                                            }}
                                                        />
                                                        <div style={{ minWidth: "50px", color: "#666", fontSize: "14px" }}>
                                                            {source.unit}
                                                        </div>
                                                    </div>
                                                    {!isElectricity && (
                                                        <div style={{ display: "flex", alignItems: "center", gap: "5px" }}>
                                                            <input
                                                                type="text"
                                                                value={powerGeneratedValues[source.id] || ""}
                                                                onChange={(e) => handlePowerGeneratedValueChange(source.id, e.target.value)}
                                                                placeholder="Power generated"
                                                                style={{
                                                                    width: "120px",
                                                                    padding: "8px",
                                                                    border: "1px solid #ccc",
                                                                    borderRadius: "4px",
                                                                    fontSize: "14px",
                                                                }}
                                                            />
                                                            <div style={{ minWidth: "50px", color: "#666", fontSize: "14px" }}>
                                                                kWh
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                                
                                {/* Summary Table */}
                                <div style={{ marginTop: "30px", marginBottom: "20px" }}>
                                    <h3 style={{ marginBottom: "15px", fontSize: "16px", fontWeight: "600" }}>Energy Balance Summary</h3>
                                    <table
                                        style={{
                                            width: "100%",
                                            borderCollapse: "collapse",
                                            border: "1px solid #ddd",
                                            fontSize: "14px",
                                        }}
                                    >
                                        <thead>
                                            <tr style={{ backgroundColor: "#f8f9fa" }}>
                                                <th style={{ padding: "10px", border: "1px solid #ddd", textAlign: "left", fontWeight: "600" }}>Energy Source</th>
                                                <th style={{ padding: "10px", border: "1px solid #ddd", textAlign: "right", fontWeight: "600" }}>Consumption</th>
                                                <th style={{ padding: "10px", border: "1px solid #ddd", textAlign: "right", fontWeight: "600" }}>Cost (NIS)</th>
                                                <th style={{ padding: "10px", border: "1px solid #ddd", textAlign: "right", fontWeight: "600" }}>Energy (kWh)</th>
                                                <th style={{ padding: "10px", border: "1px solid #ddd", textAlign: "right", fontWeight: "600" }}>Percentage</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {(() => {
                                                // Filter sources with data
                                                const sourcesWithData = energySources.filter(source => {
                                                    const hasConsumption = energyBalanceValues[source.id] && parseFloat(energyBalanceValues[source.id]) > 0;
                                                    const hasPowerGenerated = powerGeneratedValues[source.id] && parseFloat(powerGeneratedValues[source.id]) > 0;
                                                    const isElectricity = source.type === 'electricity' && electricityFromBills !== null && electricityFromBills > 0;
                                                    return hasConsumption || hasPowerGenerated || isElectricity;
                                                });

                                                // Calculate totals
                                                let totalCost = 0;
                                                let totalEnergyKwh = 0;
                                                
                                                sourcesWithData.forEach((source) => {
                                                    const isElectricity = source.type === 'electricity';
                                                    const consumption = isElectricity && electricityFromBills !== null
                                                        ? electricityFromBills
                                                        : (energyBalanceValues[source.id] ? parseFloat(energyBalanceValues[source.id]) : 0);
                                                    
                                                    const tariffUnitCostPerUnit = source.unit_cost || 0;
                                                    const cost = consumption > 0 && tariffUnitCostPerUnit > 0 
                                                        ? consumption * tariffUnitCostPerUnit 
                                                        : 0;
                                                    
                                                    const energyKwh = isElectricity 
                                                        ? (electricityFromBills !== null ? electricityFromBills : 0)
                                                        : (powerGeneratedValues[source.id] ? parseFloat(powerGeneratedValues[source.id]) : 0);
                                                    
                                                    totalCost += cost;
                                                    totalEnergyKwh += energyKwh;
                                                });

                                                return (
                                                    <>
                                                        {sourcesWithData.map((source) => {
                                                    const isElectricity = source.type === 'electricity';
                                                    const consumption = isElectricity && electricityFromBills !== null
                                                        ? electricityFromBills
                                                        : (energyBalanceValues[source.id] ? parseFloat(energyBalanceValues[source.id]) : 0);
                                                    
                                                    // Calculate cost using tariff unit_cost per unit
                                                    // Cost (NIS) = Consumption × Tariff unit_cost (NIS per unit)
                                                    const tariffUnitCostPerUnit = source.unit_cost || 0;
                                                    const cost = consumption > 0 && tariffUnitCostPerUnit > 0 
                                                        ? consumption * tariffUnitCostPerUnit 
                                                        : 0;
                                                    
                                                    // For electricity, energy (kWh) equals consumption
                                                    // For other sources, use power generated value
                                                    const energyKwh = isElectricity 
                                                        ? (electricityFromBills !== null ? parseFloat(electricityFromBills.toString()) : 0)
                                                        : (powerGeneratedValues[source.id] ? parseFloat(powerGeneratedValues[source.id]) : 0);
                                                    
                                                    // Calculate total power generated for percentage (including electricity)
                                                    const totalPowerGenerated = energySources.reduce((sum, s) => {
                                                        if (s.type === 'electricity') {
                                                            // For electricity, use consumption from bills
                                                            return sum + (electricityFromBills !== null ? parseFloat(electricityFromBills.toString()) : 0);
                                                        } else {
                                                            // For other sources, use power generated value
                                                            const power = powerGeneratedValues[s.id] ? parseFloat(powerGeneratedValues[s.id]) : 0;
                                                            return sum + power;
                                                        }
                                                    }, 0);
                                                    
                                                    const percentage = totalPowerGenerated > 0 ? (energyKwh / totalPowerGenerated) * 100 : 0;
                                                    
                                                    return (
                                                        <tr key={source.id}>
                                                            <td style={{ padding: "10px", border: "1px solid #ddd" }}>{source.name}</td>
                                                            <td style={{ padding: "10px", border: "1px solid #ddd", textAlign: "right" }}>
                                                                {consumption > 0 ? Math.round(consumption).toLocaleString() : '-'}
                                                                {consumption > 0 && <span style={{ marginLeft: "5px", color: "#666", fontSize: "12px" }}>{source.unit}</span>}
                                                            </td>
                                                            <td style={{ padding: "10px", border: "1px solid #ddd", textAlign: "right" }}>
                                                                {cost > 0 ? Math.round(cost).toLocaleString() : '-'}
                                                                {cost === 0 && consumption > 0 && tariffUnitCostPerUnit === 0 && (
                                                                    <span style={{ marginLeft: "5px", color: "#999", fontSize: "11px", fontStyle: "italic" }}>(no tariff)</span>
                                                                )}
                                                            </td>
                                                            <td style={{ padding: "10px", border: "1px solid #ddd", textAlign: "right" }}>
                                                                {energyKwh > 0 ? Math.round(energyKwh).toLocaleString() : '-'}
                                                            </td>
                                                            <td style={{ padding: "10px", border: "1px solid #ddd", textAlign: "right" }}>
                                                                {percentage > 0 ? Math.round(percentage) : '-'}
                                                                {percentage > 0 && <span style={{ marginLeft: "5px", color: "#666", fontSize: "12px" }}>%</span>}
                                                            </td>
                                                        </tr>
                                                        );
                                                    })}
                                                    
                                                    {/* Totals Row */}
                                                    {sourcesWithData.length > 0 && (
                                                        <tr style={{ backgroundColor: "#f8f9fa", fontWeight: "bold" }}>
                                                            <td style={{ padding: "10px", border: "1px solid #ddd", fontWeight: "bold" }}>Total</td>
                                                            <td style={{ padding: "10px", border: "1px solid #ddd", textAlign: "right" }}>-</td>
                                                            <td style={{ padding: "10px", border: "1px solid #ddd", textAlign: "right" }}>
                                                                {totalCost > 0 ? Math.round(totalCost).toLocaleString() : '-'}
                                                            </td>
                                                            <td style={{ padding: "10px", border: "1px solid #ddd", textAlign: "right" }}>
                                                                {totalEnergyKwh > 0 ? Math.round(totalEnergyKwh).toLocaleString() : '-'}
                                                            </td>
                                                            <td style={{ padding: "10px", border: "1px solid #ddd", textAlign: "right" }}>
                                                                100%
                                                            </td>
                                                        </tr>
                                                    )}
                                                    
                                                    {sourcesWithData.length === 0 && (
                                                        <tr>
                                                            <td colSpan={5} style={{ padding: "20px", textAlign: "center", color: "#666", fontStyle: "italic" }}>
                                                                No data entered yet. Enter values above to see the summary.
                                                            </td>
                                                        </tr>
                                                    )}
                                                    </>
                                                );
                                            })()}
                                        </tbody>
                                    </table>
                                </div>
                                
                                {/* Analysis Editor */}
                                <div style={{ marginTop: "30px" }}>
                                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "15px" }}>
                                        <h3 style={{ margin: 0, fontSize: "16px", fontWeight: "600" }}>Analysis</h3>
                                        <button
                                            onClick={handleGenerateAiAnalysis}
                                            disabled={generatingAiAnalysis}
                                            style={{
                                                padding: "8px 16px",
                                                backgroundColor: generatingAiAnalysis ? "#ccc" : "#007bff",
                                                color: "white",
                                                border: "none",
                                                borderRadius: "4px",
                                                cursor: generatingAiAnalysis ? "not-allowed" : "pointer",
                                                fontSize: "14px",
                                            }}
                                        >
                                            {generatingAiAnalysis ? "Generating..." : "Generate with AI"}
                                        </button>
                                    </div>
                                    
                                    {/* AI Response Display */}
                                    {showAiAnalysisResponse && aiAnalysisResponse && (
                                        <div style={{
                                            marginBottom: "15px",
                                            padding: "16px",
                                            backgroundColor: "#f0f9ff",
                                            border: "1px solid #bae6fd",
                                            borderRadius: "8px",
                                        }}>
                                            <h4 style={{ marginTop: 0, marginBottom: "10px", color: "#0066cc" }}>AI Generated Analysis:</h4>
                                            <div style={{
                                                whiteSpace: "pre-wrap",
                                                lineHeight: "1.6",
                                                color: "#333",
                                                marginBottom: "15px",
                                            }}>
                                                {aiAnalysisResponse}
                                            </div>
                                            <div style={{ display: "flex", gap: "10px" }}>
                                                <button
                                                    onClick={handleApplyAiAnalysis}
                                                    style={{
                                                        padding: "8px 16px",
                                                        backgroundColor: "#28a745",
                                                        color: "white",
                                                        border: "none",
                                                        borderRadius: "4px",
                                                        cursor: "pointer",
                                                        fontSize: "14px",
                                                    }}
                                                >
                                                    Apply
                                                </button>
                                                <button
                                                    onClick={handleDiscardAiAnalysis}
                                                    style={{
                                                        padding: "8px 16px",
                                                        backgroundColor: "#6c757d",
                                                        color: "white",
                                                        border: "none",
                                                        borderRadius: "4px",
                                                        cursor: "pointer",
                                                        fontSize: "14px",
                                                    }}
                                                >
                                                    Discard
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                    
                                    <ReactQuill
                                        theme="snow"
                                        value={analysisContent}
                                        onChange={setAnalysisContent}
                                        placeholder="Enter analysis text or generate using AI..."
                                        style={{ backgroundColor: "white" }}
                                    />
                                </div>
                                
                                <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "20px" }}>
                                    <button
                                        onClick={handleSaveAnalysis}
                                        disabled={savingAnalysis}
                                        style={{
                                            padding: "10px 20px",
                                            backgroundColor: savingAnalysis ? "#ccc" : "#17a2b8",
                                            color: "white",
                                            border: "none",
                                            borderRadius: "4px",
                                            cursor: savingAnalysis ? "not-allowed" : "pointer",
                                            fontSize: "14px",
                                        }}
                                    >
                                        {savingAnalysis ? "Saving Analysis..." : "Save Analysis"}
                                    </button>
                                    <button
                                        onClick={() => setShowEnergyBalanceModal(false)}
                                        disabled={savingEnergyBalance}
                                        style={{
                                            padding: "10px 20px",
                                            backgroundColor: "#6c757d",
                                            color: "white",
                                            border: "none",
                                            borderRadius: "4px",
                                            cursor: savingEnergyBalance ? "not-allowed" : "pointer",
                                            fontSize: "14px",
                                        }}
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        onClick={handleSaveEnergyBalance}
                                        disabled={savingEnergyBalance}
                                        style={{
                                            padding: "10px 20px",
                                            backgroundColor: savingEnergyBalance ? "#ccc" : "#28a745",
                                            color: "white",
                                            border: "none",
                                            borderRadius: "4px",
                                            cursor: savingEnergyBalance ? "not-allowed" : "pointer",
                                            fontSize: "14px",
                                        }}
                                    >
                                        {savingEnergyBalance ? "Saving..." : "Save"}
                                    </button>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}

            {/* General Saving Recommendations Modal */}
            {showGeneralRecommendationsModal && (
                <div
                    style={{
                        position: "fixed",
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        backgroundColor: "rgba(0, 0, 0, 0.5)",
                        display: "flex",
                        justifyContent: "center",
                        alignItems: "center",
                        zIndex: 1000,
                    }}
                    onClick={handleCloseGeneralRecommendationsModal}
                >
                    <div
                        style={{
                            backgroundColor: "white",
                            borderRadius: "8px",
                            padding: "30px",
                            maxWidth: "1000px",
                            width: "90%",
                            maxHeight: "90vh",
                            overflowY: "auto",
                            position: "relative",
                        }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px", borderBottom: "1px solid #ddd", paddingBottom: "15px" }}>
                            <h2 style={{ margin: 0 }}>General Saving Recommendations</h2>
                            <button
                                onClick={handleCloseGeneralRecommendationsModal}
                                style={{
                                    background: "none",
                                    border: "none",
                                    fontSize: "24px",
                                    cursor: "pointer",
                                    color: "#666",
                                }}
                            >
                                ×
                            </button>
                        </div>

                        <div style={{ padding: "20px" }}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
                                <h3 style={{ margin: 0, fontSize: "18px", fontWeight: "600" }}>General Saving Recommendations</h3>
                                <button
                                    onClick={handleGenerateRecommendations}
                                    disabled={generatingRecommendations}
                                    style={{
                                        padding: "10px 20px",
                                        backgroundColor: generatingRecommendations ? "#ccc" : "#007bff",
                                        color: "white",
                                        border: "none",
                                        borderRadius: "4px",
                                        cursor: generatingRecommendations ? "not-allowed" : "pointer",
                                        fontSize: "14px",
                                        fontWeight: "500",
                                    }}
                                >
                                    {generatingRecommendations ? "Generating..." : "Generate General Saving Recommendations"}
                                </button>
                            </div>

                            {generatingRecommendations && (
                                <div style={{ textAlign: "center", padding: "40px", color: "#666" }}>
                                    <p>Generating recommendations based on property information...</p>
                                    <p style={{ fontSize: "12px", marginTop: "10px", fontStyle: "italic" }}>This may take a few moments</p>
                                </div>
                            )}

                            {(recommendations.length > 0 || savedRecommendations.length > 0) && (
                                <div style={{ marginTop: generatingRecommendations ? "20px" : "0", marginBottom: "20px" }}>
                                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "15px" }}>
                                        <h4 style={{ fontSize: "16px", fontWeight: "600", margin: 0 }}>
                                            {generatingRecommendations ? "Recommendations (Generating...):" : "Edit and select recommendations to save:"}
                                        </h4>
                                        <button
                                            type="button"
                                            onClick={handleAddRecommendation}
                                            style={{
                                                padding: "6px 12px",
                                                fontSize: "13px",
                                                backgroundColor: "#28a745",
                                                color: "white",
                                                border: "none",
                                                borderRadius: "4px",
                                                cursor: "pointer",
                                                fontWeight: "500",
                                            }}
                                        >
                                            + Add Recommendation
                                        </button>
                                    </div>
                                    
                                    {/* Filter Buttons */}
                                    <div style={{ 
                                        display: "flex", 
                                        gap: "8px", 
                                        marginBottom: "15px",
                                        flexWrap: "wrap"
                                    }}>
                                        {(() => {
                                            const hasSelected = recommendations.some((_, idx) => selectedRecommendations[idx] && !deletedRecommendations[idx]);
                                            const hasUnselected = recommendations.some((_, idx) => !selectedRecommendations[idx] && !deletedRecommendations[idx]);
                                            const hasEdited = recommendations.some((_, idx) => isRecommendationEdited(idx) && !deletedRecommendations[idx] && !isUserAdded[idx]);
                                            const hasSaved = recommendations.some((_, idx) => !isNewRecommendation[idx] && !deletedRecommendations[idx]);
                                            const hasDeleted = deletedRecommendations.some(deleted => deleted);
                                            const hasUserAdded = isUserAdded.some((added, idx) => added && !deletedRecommendations[idx]);
                                            
                                            const filters = [
                                                { key: 'all' as const, label: 'All', show: true },
                                                { key: 'selected' as const, label: 'Selected', show: hasSelected },
                                                { key: 'unselected' as const, label: 'Unselected', show: hasUnselected },
                                                { key: 'edited' as const, label: 'Edited', show: hasEdited },
                                                { key: 'saved' as const, label: 'Saved', show: hasSaved },
                                                { key: 'deleted' as const, label: 'Deleted', show: hasDeleted },
                                                { key: 'user_added' as const, label: 'User Added', show: hasUserAdded },
                                            ];
                                            
                                            return filters
                                                .filter(f => f.show)
                                                .map(filter => (
                                                    <button
                                                        key={filter.key}
                                                        type="button"
                                                        onClick={() => setActiveFilter(filter.key)}
                                                        style={{
                                                            padding: "6px 12px",
                                                            fontSize: "13px",
                                                            fontWeight: "500",
                                                            border: "1px solid #ddd",
                                                            borderRadius: "4px",
                                                            cursor: "pointer",
                                                            backgroundColor: activeFilter === filter.key ? "#007bff" : "#fff",
                                                            color: activeFilter === filter.key ? "#fff" : "#333",
                                                            transition: "all 0.2s",
                                                        }}
                                                    >
                                                        {filter.label}
                                                    </button>
                                                ));
                                        })()}
                                    </div>
                                    
                                    <div style={{
                                        maxHeight: "500px",
                                        overflowY: "auto",
                                        border: "1px solid #ddd",
                                        borderRadius: "4px",
                                        padding: "15px",
                                        backgroundColor: "#f9f9f9"
                                    }}>
                                        {(() => {
                                            // Use order array if available, otherwise use sequential order
                                            const currentOrder = recommendationOrder.length === recommendations.length 
                                                ? recommendationOrder 
                                                : recommendations.map((_, i) => i);
                                            
                                            return currentOrder
                                                .map((originalIndex, displayIndex) => {
                                                    if (originalIndex >= recommendations.length) return null;
                                                    const recommendation = recommendations[originalIndex];
                                                    return {
                                                        recommendation,
                                                        originalIndex,
                                                        displayIndex,
                                                        isNew: isNewRecommendation[originalIndex],
                                                        isSelected: selectedRecommendations[originalIndex],
                                                        isEdited: isRecommendationEdited(originalIndex),
                                                        isDeleted: deletedRecommendations[originalIndex],
                                                        isUserAdded: isUserAdded[originalIndex]
                                                    };
                                                })
                                                .filter((item): item is NonNullable<typeof item> => {
                                                    if (!item) return false;
                                                    const { isSelected, isEdited, isDeleted, isNew, isUserAdded } = item;
                                                    switch (activeFilter) {
                                                        case 'selected':
                                                            return isSelected && !isDeleted;
                                                        case 'unselected':
                                                            return !isSelected && !isDeleted;
                                                        case 'edited':
                                                            return isEdited && !isDeleted && !isUserAdded;
                                                        case 'saved':
                                                            return !isNew && !isDeleted;
                                                        case 'deleted':
                                                            return isDeleted;
                                                        case 'user_added':
                                                            return isUserAdded && !isDeleted;
                                                        case 'all':
                                                        default:
                                                            return true;
                                                    }
                                                })
                                                .map(({ recommendation, originalIndex, displayIndex, isEdited, isDeleted, isNew, isUserAdded }) => (
                                                <div
                                                    key={originalIndex}
                                                    draggable={!isDeleted && activeFilter !== 'deleted'}
                                                    onDragStart={() => handleDragStart(displayIndex)}
                                                    onDragOver={(e) => handleDragOver(e, displayIndex)}
                                                    onDrop={(e) => handleDrop(e, displayIndex)}
                                                    onDragEnd={handleDragEnd}
                                                    style={{
                                                        padding: isDeleted ? "8px" : "12px",
                                                        marginBottom: "15px",
                                                        backgroundColor: "white",
                                                        borderRadius: "4px",
                                                        border: selectedRecommendations[originalIndex] && !isDeleted ? "2px solid #28a745" : "1px solid #e0e0e0",
                                                        position: "relative",
                                                        cursor: !isDeleted && activeFilter !== 'deleted' ? "move" : "default",
                                                        opacity: draggedIndex === displayIndex ? 0.5 : (isDeleted ? 0.6 : 1),
                                                    }}
                                                >
                                                    {isDeleted && (
                                                        <div style={{
                                                            position: "absolute",
                                                            top: 0,
                                                            left: 0,
                                                            right: 0,
                                                            bottom: 0,
                                                            backgroundColor: "rgba(255, 192, 192, 0.3)",
                                                            borderRadius: "4px",
                                                            zIndex: 10,
                                                            pointerEvents: "none"
                                                        }} />
                                                    )}
                                                    {isDeleted ? (
                                                        <div style={{
                                                            display: "flex",
                                                            alignItems: "center",
                                                            justifyContent: "center",
                                                            height: "40px",
                                                            padding: "8px",
                                                            border: "1px solid #ccc",
                                                            borderRadius: "4px",
                                                            backgroundColor: "#f5f5f5",
                                                            position: "relative",
                                                            zIndex: 20,
                                                        }}>
                                                            <span style={{
                                                                flex: 1,
                                                                overflow: "hidden",
                                                                textOverflow: "ellipsis",
                                                                whiteSpace: "nowrap",
                                                                fontSize: "13px",
                                                                color: "#666",
                                                                marginRight: "10px",
                                                            }}>
                                                                {recommendation.length > 100 ? recommendation.substring(0, 100) + "..." : recommendation}
                                                            </span>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleUndeleteRecommendation(originalIndex)}
                                                                style={{
                                                                    padding: "6px 12px",
                                                                    fontSize: "12px",
                                                                    backgroundColor: "#28a745",
                                                                    color: "white",
                                                                    border: "none",
                                                                    borderRadius: "4px",
                                                                    cursor: "pointer",
                                                                    flexShrink: 0,
                                                                }}
                                                            >
                                                                Undelete
                                                            </button>
                                                        </div>
                                                    ) : (
                                                        <div style={{ display: "flex", alignItems: "flex-start" }}>
                                                            {activeFilter !== 'deleted' && (
                                                                <div
                                                                    style={{
                                                                        padding: "4px",
                                                                        cursor: "move",
                                                                        color: "#999",
                                                                        display: "flex",
                                                                        alignItems: "center",
                                                                        justifyContent: "center",
                                                                        marginRight: "8px",
                                                                        marginTop: "4px",
                                                                    }}
                                                                    title="Drag to reorder"
                                                                >
                                                                    <FaGripVertical size={16} />
                                                                </div>
                                                            )}
                                                            <div style={{ 
                                                                display: "flex", 
                                                                flexDirection: "column", 
                                                                alignItems: "center", 
                                                                marginRight: "12px"
                                                            }}>
                                                                <input
                                                                    type="checkbox"
                                                                    checked={selectedRecommendations[originalIndex] || false}
                                                                    onChange={() => handleToggleRecommendation(originalIndex)}
                                                                    style={{
                                                                        marginTop: "4px",
                                                                        marginBottom: "8px",
                                                                        cursor: "pointer",
                                                                        width: "18px",
                                                                        height: "18px",
                                                                        flexShrink: 0,
                                                                    }}
                                                                />
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleDeleteRecommendation(originalIndex)}
                                                                    style={{
                                                                        padding: "4px",
                                                                        backgroundColor: "transparent",
                                                                        border: "none",
                                                                        cursor: "pointer",
                                                                        color: "#dc3545",
                                                                        display: "flex",
                                                                        alignItems: "center",
                                                                        justifyContent: "center",
                                                                    }}
                                                                    title="Delete recommendation"
                                                                >
                                                                    <FaTrash size={14} />
                                                                </button>
                                                            </div>
                                                            <div style={{ flex: 1, position: "relative" }}>
                                                                <textarea
                                                                    value={recommendation}
                                                                    onChange={(e) => handleRecommendationChange(originalIndex, e.target.value)}
                                                                    style={{
                                                                        width: "100%",
                                                                        minHeight: "80px",
                                                                        padding: "10px",
                                                                        lineHeight: "1.6",
                                                                        color: "#333",
                                                                        fontSize: "13px",
                                                                        fontFamily: "inherit",
                                                                        border: "1px solid #ccc",
                                                                        borderRadius: "4px",
                                                                        resize: "vertical",
                                                                        backgroundColor: selectedRecommendations[originalIndex] ? "#fff" : "#f5f5f5",
                                                                    }}
                                                                    placeholder={isUserAdded ? "Enter your recommendation..." : "Edit recommendation text..."}
                                                                />
                                                                {!isDeleted && (
                                                                    <div style={{ 
                                                                        marginTop: "8px", 
                                                                        display: "flex", 
                                                                        alignItems: "center", 
                                                                        justifyContent: "flex-end",
                                                                        gap: "10px"
                                                                    }}>
                                                                        {isNew && (
                                                                            <span style={{
                                                                                fontSize: "11px",
                                                                                color: "#ff9800",
                                                                                fontStyle: "italic",
                                                                            }}>
                                                                                Unsaved
                                                                            </span>
                                                                        )}
                                                                        {!isUserAdded && isEdited && (
                                                                            <>
                                                                                <span style={{ 
                                                                                    fontSize: "12px", 
                                                                                    color: "#ff9800", 
                                                                                    fontWeight: "500" 
                                                                                }}>
                                                                                    Edited
                                                                                </span>
                                                                                <button
                                                                                    type="button"
                                                                                    onMouseDown={(e) => {
                                                                                        e.preventDefault();
                                                                                        setShowOriginalTooltip(originalIndex);
                                                                                    }}
                                                                                    onMouseUp={() => setShowOriginalTooltip(null)}
                                                                                    onMouseLeave={() => setShowOriginalTooltip(null)}
                                                                                    style={{
                                                                                        padding: "4px 8px",
                                                                                        fontSize: "11px",
                                                                                        backgroundColor: "#007bff",
                                                                                        color: "white",
                                                                                        border: "none",
                                                                                        borderRadius: "3px",
                                                                                        cursor: "pointer",
                                                                                    }}
                                                                                >
                                                                                    See original
                                                                                </button>
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={() => handleResetRecommendation(originalIndex)}
                                                                                    style={{
                                                                                        padding: "4px 8px",
                                                                                        fontSize: "11px",
                                                                                        backgroundColor: "#6c757d",
                                                                                        color: "white",
                                                                                        border: "none",
                                                                                        borderRadius: "3px",
                                                                                        cursor: "pointer",
                                                                                    }}
                                                                                >
                                                                                    Reset
                                                                                </button>
                                                                            </>
                                                                        )}
                                                                    </div>
                                                                )}
                                                                {!isDeleted && showOriginalTooltip === originalIndex && (
                                                                    <div 
                                                                        style={{
                                                                            position: "absolute",
                                                                            left: "0",
                                                                            right: "0",
                                                                            top: "100%",
                                                                            marginTop: "5px",
                                                                            padding: "15px",
                                                                            backgroundColor: "#fff",
                                                                            border: "2px solid #007bff",
                                                                            borderRadius: "6px",
                                                                            boxShadow: "0 4px 12px rgba(0,0,0,0.2)",
                                                                            zIndex: 1000,
                                                                            width: "100%",
                                                                            fontSize: "13px",
                                                                            lineHeight: "1.6",
                                                                            color: "#333",
                                                                            whiteSpace: "pre-wrap",
                                                                            maxHeight: "300px",
                                                                            overflowY: "auto",
                                                                        }}
                                                                        onMouseDown={(e) => e.stopPropagation()}
                                                                    >
                                                                        <div style={{ 
                                                                            fontSize: "14px", 
                                                                            fontWeight: "600", 
                                                                            color: "#007bff",
                                                                            marginBottom: "10px",
                                                                            borderBottom: "1px solid #e0e0e0",
                                                                            paddingBottom: "8px"
                                                                        }}>
                                                                            Original text:
                                                                        </div>
                                                                        <div style={{ 
                                                                            marginTop: "8px",
                                                                            padding: "12px",
                                                                            backgroundColor: "#f8f9fa",
                                                                            borderRadius: "4px",
                                                                            border: "1px solid #e0e0e0",
                                                                            fontSize: "13px",
                                                                            lineHeight: "1.7"
                                                                        }}>
                                                                            {originalRecommendations[originalIndex]}
                                                                        </div>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            ))
                                        })()}
                                    </div>
                                    <div style={{ marginTop: "15px", fontSize: "14px", color: "#666" }}>
                                        {selectedRecommendations.filter(Boolean).length} of {recommendations.length} recommendations selected
                                    </div>
                                </div>
                            )}

                            {!generatingRecommendations && recommendations.length === 0 && savedRecommendations.length === 0 && (
                                <div style={{ marginBottom: "20px" }}>
                                    <h4 style={{ marginBottom: "15px", fontSize: "16px", fontWeight: "600" }}>
                                        Edit and select recommendations to save:
                                    </h4>
                                    <div style={{
                                        maxHeight: "500px",
                                        overflowY: "auto",
                                        border: "1px solid #ddd",
                                        borderRadius: "4px",
                                        padding: "15px",
                                        backgroundColor: "#f9f9f9"
                                    }}>
                                        {recommendations.map((recommendation, index) => {
                                            const isEdited = isRecommendationEdited(index);
                                            const isDeleted = deletedRecommendations[index];
                                            const isNew = isNewRecommendation[index];
                                            return (
                                                <div
                                                    key={index}
                                                    style={{
                                                        padding: isDeleted ? "8px" : "12px",
                                                        marginBottom: "15px",
                                                        backgroundColor: "white",
                                                        borderRadius: "4px",
                                                        border: selectedRecommendations[index] && !isDeleted ? "2px solid #28a745" : "1px solid #e0e0e0",
                                                        opacity: isDeleted ? 0.6 : 1,
                                                        position: "relative",
                                                        height: isDeleted ? "auto" : "auto",
                                                    }}
                                                >
                                                    {isDeleted && (
                                                        <div style={{
                                                            position: "absolute",
                                                            top: 0,
                                                            left: 0,
                                                            right: 0,
                                                            bottom: 0,
                                                            backgroundColor: "rgba(255, 192, 192, 0.3)",
                                                            borderRadius: "4px",
                                                            zIndex: 10,
                                                            pointerEvents: "none"
                                                        }} />
                                                    )}
                                                    {isDeleted ? (
                                                        <div style={{
                                                            display: "flex",
                                                            alignItems: "center",
                                                            justifyContent: "center",
                                                            height: "40px",
                                                            padding: "8px",
                                                            border: "1px solid #ccc",
                                                            borderRadius: "4px",
                                                            backgroundColor: "#f5f5f5",
                                                            position: "relative",
                                                            zIndex: 20,
                                                        }}>
                                                            <span style={{
                                                                flex: 1,
                                                                overflow: "hidden",
                                                                textOverflow: "ellipsis",
                                                                whiteSpace: "nowrap",
                                                                fontSize: "13px",
                                                                color: "#666",
                                                                marginRight: "10px",
                                                            }}>
                                                                {recommendation.length > 100 ? recommendation.substring(0, 100) + "..." : recommendation}
                                                            </span>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleUndeleteRecommendation(index)}
                                                                style={{
                                                                    padding: "6px 12px",
                                                                    fontSize: "12px",
                                                                    backgroundColor: "#28a745",
                                                                    color: "white",
                                                                    border: "none",
                                                                    borderRadius: "4px",
                                                                    cursor: "pointer",
                                                                    flexShrink: 0,
                                                                }}
                                                            >
                                                                Undelete
                                                            </button>
                                                        </div>
                                                    ) : (
                                                        <div style={{ display: "flex", alignItems: "flex-start" }}>
                                                            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginRight: "12px" }}>
                                                                <input
                                                                    type="checkbox"
                                                                    checked={selectedRecommendations[index] || false}
                                                                    onChange={() => handleToggleRecommendation(index)}
                                                                    style={{
                                                                        marginTop: "4px",
                                                                        marginBottom: "8px",
                                                                        cursor: "pointer",
                                                                        width: "18px",
                                                                        height: "18px",
                                                                        flexShrink: 0,
                                                                    }}
                                                                />
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleDeleteRecommendation(index)}
                                                                    style={{
                                                                        padding: "4px",
                                                                        backgroundColor: "transparent",
                                                                        border: "none",
                                                                        cursor: "pointer",
                                                                        color: "#dc3545",
                                                                        display: "flex",
                                                                        alignItems: "center",
                                                                        justifyContent: "center",
                                                                    }}
                                                                    title="Delete recommendation"
                                                                >
                                                                    <FaTrash size={14} />
                                                                </button>
                                                            </div>
                                                            <div style={{ flex: 1, position: "relative" }}>
                                                                <textarea
                                                                    value={recommendation}
                                                                    onChange={(e) => handleRecommendationChange(index, e.target.value)}
                                                                    style={{
                                                                        width: "100%",
                                                                        minHeight: "80px",
                                                                        padding: "10px",
                                                                        lineHeight: "1.6",
                                                                        color: "#333",
                                                                        fontSize: "13px",
                                                                        fontFamily: "inherit",
                                                                        border: "1px solid #ccc",
                                                                        borderRadius: "4px",
                                                                        resize: "vertical",
                                                                        backgroundColor: selectedRecommendations[index] ? "#fff" : "#f5f5f5",
                                                                    }}
                                                                    placeholder="Edit recommendation text..."
                                                                />
                                                            {(!isDeleted && (isEdited || isNew)) && (
                                                                <div style={{ 
                                                                    marginTop: "8px", 
                                                                    display: "flex", 
                                                                    alignItems: "center", 
                                                                    justifyContent: "flex-end",
                                                                    gap: "10px"
                                                                }}>
                                                                    {isNew && (
                                                                        <span style={{
                                                                            fontSize: "11px",
                                                                            color: "#ff9800",
                                                                            fontStyle: "italic",
                                                                        }}>
                                                                            Unsaved
                                                                        </span>
                                                                    )}
                                                                    {isEdited && (
                                                                        <>
                                                                            <span style={{ 
                                                                                fontSize: "12px", 
                                                                                color: "#ff9800", 
                                                                                fontWeight: "500" 
                                                                            }}>
                                                                                Edited
                                                                            </span>
                                                                            <button
                                                                                type="button"
                                                                                onMouseDown={(e) => {
                                                                                    e.preventDefault();
                                                                                    setShowOriginalTooltip(index);
                                                                                }}
                                                                                onMouseUp={() => setShowOriginalTooltip(null)}
                                                                                onMouseLeave={() => setShowOriginalTooltip(null)}
                                                                                style={{
                                                                                    padding: "4px 8px",
                                                                                    fontSize: "11px",
                                                                                    backgroundColor: "#007bff",
                                                                                    color: "white",
                                                                                    border: "none",
                                                                                    borderRadius: "3px",
                                                                                    cursor: "pointer",
                                                                                }}
                                                                            >
                                                                                See original
                                                                            </button>
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => handleResetRecommendation(index)}
                                                                                style={{
                                                                                    padding: "4px 8px",
                                                                                    fontSize: "11px",
                                                                                    backgroundColor: "#6c757d",
                                                                                    color: "white",
                                                                                    border: "none",
                                                                                    borderRadius: "3px",
                                                                                    cursor: "pointer",
                                                                                }}
                                                                            >
                                                                                Reset
                                                                            </button>
                                                                        </>
                                                                    )}
                                                                </div>
                                                            )}
                                                            {!isDeleted && showOriginalTooltip === index && (
                                                                <div 
                                                                    style={{
                                                                        position: "absolute",
                                                                        left: "0",
                                                                        right: "0",
                                                                        top: "100%",
                                                                        marginTop: "5px",
                                                                        padding: "15px",
                                                                        backgroundColor: "#fff",
                                                                        border: "2px solid #007bff",
                                                                        borderRadius: "6px",
                                                                        boxShadow: "0 4px 12px rgba(0,0,0,0.2)",
                                                                        zIndex: 1000,
                                                                        width: "100%",
                                                                        fontSize: "13px",
                                                                        lineHeight: "1.6",
                                                                        color: "#333",
                                                                        whiteSpace: "pre-wrap",
                                                                        maxHeight: "300px",
                                                                        overflowY: "auto",
                                                                    }}
                                                                    onMouseDown={(e) => e.stopPropagation()}
                                                                >
                                                                    <div style={{ 
                                                                        fontSize: "14px", 
                                                                        fontWeight: "600", 
                                                                        color: "#007bff",
                                                                        marginBottom: "10px",
                                                                        borderBottom: "1px solid #e0e0e0",
                                                                        paddingBottom: "8px"
                                                                    }}>
                                                                        Original text:
                                                                    </div>
                                                                    <div style={{ 
                                                                        marginTop: "8px",
                                                                        padding: "12px",
                                                                        backgroundColor: "#f8f9fa",
                                                                        borderRadius: "4px",
                                                                        border: "1px solid #e0e0e0",
                                                                        fontSize: "13px",
                                                                        lineHeight: "1.7"
                                                                    }}>
                                                                        {originalRecommendations[index]}
                                                                    </div>
                                                                </div>
                                                            )}
                                                            {!isDeleted && showOriginalTooltip === index && (
                                                                <div 
                                                                    style={{
                                                                        position: "absolute",
                                                                        left: "0",
                                                                        right: "0",
                                                                        top: "100%",
                                                                        marginTop: "5px",
                                                                        padding: "15px",
                                                                        backgroundColor: "#fff",
                                                                        border: "2px solid #007bff",
                                                                        borderRadius: "6px",
                                                                        boxShadow: "0 4px 12px rgba(0,0,0,0.2)",
                                                                        zIndex: 1000,
                                                                        width: "100%",
                                                                        fontSize: "13px",
                                                                        lineHeight: "1.6",
                                                                        color: "#333",
                                                                        whiteSpace: "pre-wrap",
                                                                        maxHeight: "300px",
                                                                        overflowY: "auto",
                                                                    }}
                                                                    onMouseDown={(e) => e.stopPropagation()}
                                                                >
                                                                    <div style={{ 
                                                                        fontSize: "14px", 
                                                                        fontWeight: "600", 
                                                                        color: "#007bff",
                                                                        marginBottom: "10px",
                                                                        borderBottom: "1px solid #e0e0e0",
                                                                        paddingBottom: "8px"
                                                                    }}>
                                                                        Original text:
                                                                    </div>
                                                                    <div style={{ 
                                                                        marginTop: "8px",
                                                                        padding: "12px",
                                                                        backgroundColor: "#f8f9fa",
                                                                        borderRadius: "4px",
                                                                        border: "1px solid #e0e0e0",
                                                                        fontSize: "13px",
                                                                        lineHeight: "1.7"
                                                                    }}>
                                                                        {originalRecommendations[index]}
                                                                    </div>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                    <div style={{ marginTop: "15px", fontSize: "14px", color: "#666" }}>
                                        {selectedRecommendations.filter(Boolean).length} of {recommendations.length} recommendations selected
                                    </div>
                                </div>
                            )}

                            {!generatingRecommendations && recommendations.length === 0 && savedRecommendations.length === 0 && (
                                <div style={{ textAlign: "center", padding: "40px", color: "#666" }}>
                                    <p>Click "Generate General Saving Recommendations" to create recommendations based on your property information.</p>
                                </div>
                            )}

                            {!generatingRecommendations && savedRecommendations.length > 0 && recommendations.length === 0 && (
                                <div style={{ marginBottom: "20px" }}>
                                    <h4 style={{ marginBottom: "15px", fontSize: "16px", fontWeight: "600", color: "#28a745" }}>
                                        Saved Recommendations:
                                    </h4>
                                    <div style={{
                                        maxHeight: "500px",
                                        overflowY: "auto",
                                        border: "1px solid #ddd",
                                        borderRadius: "4px",
                                        padding: "15px",
                                        backgroundColor: "#f9f9f9"
                                    }}>
                                        {savedRecommendations.map((recommendation, index) => (
                                            <div
                                                key={index}
                                                style={{
                                                    padding: "12px",
                                                    marginBottom: "15px",
                                                    backgroundColor: "white",
                                                    borderRadius: "4px",
                                                    border: "1px solid #e0e0e0",
                                                    lineHeight: "1.6",
                                                    color: "#333",
                                                    fontSize: "13px",
                                                    whiteSpace: "pre-wrap",
                                                }}
                                            >
                                                {recommendation}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "20px", paddingTop: "20px", borderTop: "1px solid #ddd" }}>
                                <button
                                    onClick={handleCloseGeneralRecommendationsModal}
                                    disabled={savingRecommendations}
                                    style={{
                                        padding: "10px 20px",
                                        backgroundColor: "#6c757d",
                                        color: "white",
                                        border: "none",
                                        borderRadius: "4px",
                                        cursor: savingRecommendations ? "not-allowed" : "pointer",
                                        fontSize: "14px",
                                    }}
                                >
                                    {recommendations.length > 0 && recommendations.length !== savedRecommendations.length ? "Cancel" : "Close"}
                                </button>
                                {recommendations.length > 0 && (
                                    <button
                                        onClick={handleSaveRecommendations}
                                        disabled={savingRecommendations || selectedRecommendations.filter(Boolean).length === 0}
                                        style={{
                                            padding: "10px 20px",
                                            backgroundColor: savingRecommendations || selectedRecommendations.filter(Boolean).length === 0 ? "#ccc" : "#28a745",
                                            color: "white",
                                            border: "none",
                                            borderRadius: "4px",
                                            cursor: savingRecommendations || selectedRecommendations.filter(Boolean).length === 0 ? "not-allowed" : "pointer",
                                            fontSize: "14px",
                                            fontWeight: "500",
                                        }}
                                    >
                                        {savingRecommendations ? "Saving..." : `Save Selected (${selectedRecommendations.filter(Boolean).length})`}
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Energy Saving Opportunities Modal */}
            {showEnergySavingModal && (
                <div
                    style={{
                        position: "fixed",
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        backgroundColor: "rgba(0, 0, 0, 0.5)",
                        display: "flex",
                        justifyContent: "center",
                        alignItems: "center",
                        zIndex: 1000,
                    }}
                    onClick={handleCloseEnergySavingModal}
                >
                    <div
                        style={{
                            backgroundColor: "white",
                            borderRadius: "8px",
                            padding: "30px",
                            maxWidth: "950px",
                            width: "95%",
                            maxHeight: "90vh",
                            overflowY: "auto",
                            position: "relative",
                        }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px", borderBottom: "1px solid #ddd", paddingBottom: "15px" }}>
                            <h2 style={{ margin: 0 }}>Energy Saving Opportunities</h2>
                            <button
                                onClick={handleCloseEnergySavingModal}
                                style={{
                                    background: "none",
                                    border: "none",
                                    fontSize: "24px",
                                    cursor: "pointer",
                                    color: "#666",
                                }}
                            >
                                ×
                            </button>
                        </div>

                        <div style={{ marginBottom: "12px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                            <button
                                type="button"
                                onClick={handleSaveEnergySavingOpportunities}
                                disabled={savingEnergySaving}
                                style={{
                                    padding: "8px 16px",
                                    backgroundColor: savingEnergySaving ? "#ccc" : "#007bff",
                                    color: "white",
                                    border: "none",
                                    borderRadius: "4px",
                                    cursor: savingEnergySaving ? "not-allowed" : "pointer",
                                    fontSize: "14px",
                                }}
                            >
                                {savingEnergySaving ? "Saving..." : "Save"}
                            </button>
                            <button
                                type="button"
                                onClick={addEnergySavingRow}
                                style={{
                                    padding: "8px 16px",
                                    backgroundColor: "#28a745",
                                    color: "white",
                                    border: "none",
                                    borderRadius: "4px",
                                    cursor: "pointer",
                                    fontSize: "14px",
                                }}
                            >
                                + Add Row
                            </button>
                        </div>

                        {loadingEnergySaving ? (
                            <p style={{ textAlign: "center", padding: "20px", color: "#666" }}>Loading...</p>
                        ) : (
                        <table
                            style={{
                                width: "100%",
                                borderCollapse: "collapse",
                                border: "1px solid #000",
                            }}
                        >
                            <thead>
                                <tr>
                                    <th style={{ backgroundColor: "#a5d6a7", padding: "12px", border: "1px solid #000", textAlign: "center", width: "50px" }}>No.</th>
                                    <th style={{ backgroundColor: "#a5d6a7", padding: "12px", border: "1px solid #000", textAlign: "left" }}>Energy saving opportunities</th>
                                    <th style={{ backgroundColor: "#a5d6a7", padding: "12px", border: "1px solid #000", textAlign: "right" }}>Implementation cost(NIS)</th>
                                    <th colSpan={2} style={{ backgroundColor: "#a5d6a7", padding: "12px", border: "1px solid #000", textAlign: "center" }}>Saving</th>
                                    <th style={{ backgroundColor: "#a5d6a7", padding: "12px", border: "1px solid #000", textAlign: "right" }}>SPBP(year)</th>
                                    <th style={{ backgroundColor: "#a5d6a7", padding: "8px", border: "1px solid #000", width: "44px" }}></th>
                                </tr>
                                <tr>
                                    <th style={{ backgroundColor: "#a5d6a7", border: "1px solid #000" }}></th>
                                    <th style={{ backgroundColor: "#a5d6a7", border: "1px solid #000" }}></th>
                                    <th style={{ backgroundColor: "#a5d6a7", border: "1px solid #000" }}></th>
                                    <th style={{ backgroundColor: "#a5d6a7", padding: "8px", border: "1px solid #000", textAlign: "right" }}>kWh/Year</th>
                                    <th style={{ backgroundColor: "#a5d6a7", padding: "8px", border: "1px solid #000", textAlign: "right" }}>NIS/Year</th>
                                    <th style={{ backgroundColor: "#a5d6a7", border: "1px solid #000" }}></th>
                                    <th style={{ backgroundColor: "#a5d6a7", border: "1px solid #000" }}></th>
                                </tr>
                            </thead>
                            <tbody>
                                {energySavingRows.map((row, index) => {
                                    const spbp = row.savingNisPerYear > 0
                                        ? row.implementationCost / row.savingNisPerYear
                                        : (row.implementationCost === 0 ? 0 : null);
                                    return (
                                        <tr key={row.id}>
                                            <td style={{ padding: "8px", border: "1px solid #000", textAlign: "center" }}>{index + 1}</td>
                                            <td style={{ padding: "8px", border: "1px solid #000" }}>
                                                <input
                                                    type="text"
                                                    value={row.description}
                                                    onChange={(e) => updateEnergySavingRow(row.id, "description", e.target.value)}
                                                    placeholder="e.g. Replacement fluorescent lights with LED"
                                                    style={{ width: "100%", border: "1px solid #ccc", padding: "6px 8px", borderRadius: "4px" }}
                                                />
                                            </td>
                                            <td style={{ padding: "8px", border: "1px solid #000", textAlign: "right" }}>
                                                <input
                                                    type="number"
                                                    min={0}
                                                    step={1}
                                                    value={row.implementationCost || ""}
                                                    onChange={(e) => updateEnergySavingRow(row.id, "implementationCost", e.target.value)}
                                                    style={{ width: "100%", border: "1px solid #ccc", padding: "6px 8px", borderRadius: "4px", textAlign: "right" }}
                                                />
                                            </td>
                                            <td style={{ padding: "8px", border: "1px solid #000", textAlign: "right" }}>
                                                <input
                                                    type="number"
                                                    min={0}
                                                    step={1}
                                                    value={row.savingKwhPerYear || ""}
                                                    onChange={(e) => updateEnergySavingRow(row.id, "savingKwhPerYear", e.target.value)}
                                                    style={{ width: "100%", border: "1px solid #ccc", padding: "6px 8px", borderRadius: "4px", textAlign: "right" }}
                                                />
                                            </td>
                                            <td style={{ padding: "8px", border: "1px solid #000", textAlign: "right" }}>
                                                <input
                                                    type="number"
                                                    min={0}
                                                    step={0.01}
                                                    value={row.savingNisPerYear || ""}
                                                    onChange={(e) => updateEnergySavingRow(row.id, "savingNisPerYear", e.target.value)}
                                                    style={{ width: "100%", border: "1px solid #ccc", padding: "6px 8px", borderRadius: "4px", textAlign: "right" }}
                                                />
                                            </td>
                                            <td style={{ padding: "8px", border: "1px solid #000", textAlign: "right" }}>
                                                {spbp !== null ? spbp.toFixed(2) : "—"}
                                            </td>
                                            <td style={{ padding: "4px", border: "1px solid #000", textAlign: "center" }}>
                                                <button
                                                    type="button"
                                                    onClick={() => deleteEnergySavingRow(row.id)}
                                                    title="Delete row"
                                                    style={{
                                                        background: "none",
                                                        border: "none",
                                                        cursor: "pointer",
                                                        padding: "4px",
                                                        color: "#c62828",
                                                    }}
                                                >
                                                    <FaTrash />
                                                </button>
                                            </td>
                                        </tr>
                                    );
                                })}
                                <tr style={{ backgroundColor: "#c8e6c9", fontWeight: "bold" }}>
                                    <td style={{ padding: "10px 12px", border: "1px solid #000" }}></td>
                                    <td style={{ padding: "10px 12px", border: "1px solid #000" }}>Total</td>
                                    <td style={{ padding: "10px 12px", border: "1px solid #000", textAlign: "right" }}>
                                        {energySavingRows.reduce((s, r) => s + (r.implementationCost || 0), 0).toLocaleString()}
                                    </td>
                                    <td style={{ padding: "10px 12px", border: "1px solid #000", textAlign: "right" }}>
                                        {energySavingRows.reduce((s, r) => s + (r.savingKwhPerYear || 0), 0).toLocaleString()}
                                    </td>
                                    <td style={{ padding: "10px 12px", border: "1px solid #000", textAlign: "right" }}>
                                        {energySavingRows.reduce((s, r) => s + (r.savingNisPerYear || 0), 0).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                                    </td>
                                    <td style={{ padding: "10px 12px", border: "1px solid #000" }}></td>
                                    <td style={{ padding: "10px 12px", border: "1px solid #000" }}></td>
                                </tr>
                            </tbody>
                        </table>
                        )}
                    </div>
                </div>
            )}
        </div>
    )
}
export default PropertyView;