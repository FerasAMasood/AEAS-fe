import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import ReactQuill from 'react-quill';
import 'react-quill/dist/quill.snow.css';
import { getAuthHeaders, getAuthToken } from '../../utils/auth';
import { useNotification } from '../../contexts/NotificationContext';
import { getApiUrl } from '../../utils/apiConfig';

interface SummaryFormProps {}

const SummaryForm: React.FC<SummaryFormProps> = () => {
    const { id : reportId} = useParams<{ id: string }>()
  const { showNotification } = useNotification();
  const navigate = useNavigate();
  const [content, setContent] = useState<string>('');
  const [summaryId, setSummaryId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<{ user: string; date: string } | null>(null);
  const [aiRewriting, setAiRewriting] = useState(false);
  const [aiResponse, setAiResponse] = useState<string>('');
  const [showAiResponse, setShowAiResponse] = useState(false);
  
  const defaultContent = `The goal of the GROW project is to enhance economic empowerment and increase prosperity for low-income women and youth, particularly female youth, in the West Bank. The project will seek to achieve this by adopting a gender transformative approach aimed at recognizing, formalizing, and amplifying women's existing roles in key value chains whilst promoting women's increased decision-making and control over income, assets, and productive resources. This project will focus specifically on value chains, where significant potential exists to empower women, including female youth, to move beyond their essential but largely unrecognized roles, ultimately contributing to their increased agency in both economic and social spheres. Towards this end within the renewable energy sector, Grow Project is set to leverage energy-and economic related national policies to advance the recognition of women not only as users of energy, but also as providers and decision makers at all levels of the energy value chain. Such transformation shall result in increased opportunities for women and men to benefit fully from the energy sector's economic and investment opportunities, as well as expand emission reduction opportunities.

Energy Audit aims to reduce energy consumption by a minimum of 20% through the renovation of homes and association buildings, and the renovation primarily targets the consumption of their electrical appliances and building veneer by raising the insulation of walls, roofs, doors and windows. Each building will be studied separately, and the elements related to energy, water and the internal environment will be evaluated to reduce energy consumptionEach building will be studied separately, and the elements related to energy, water and the internal environment will be evaluated in order to reduce energy consumption. In addition, the auditor will provide advice and guidance on saving energy for the target groups.

An energy Audit study was performed for "Rummanah Charity Association buildings" the kindergarten and the association building in Rummanah village in Jenin city. The study objective was to obtain an overview of existing energy consuming systems related to lighting and electrical appliances, heating and cooling systems. T o identify areas of inefficiencies and develop economically feasible technical solutions for reducing energy consumption and improving efficiency.


Walk-through and data collections wereas performed to count the area of the building, number of devices, number of occupancies, getting more details from the employees, to determine the consumption of each device if possible. Energy savings opportunities for the major systems that consumed energy have been identified, which include electrical appliances, and no/low-cost opportunities.

`;

  useEffect(() => {
    if (!reportId) {
      console.error("Report ID is required to add a summary.");
      navigate("/");
      return;
    }

    // Try to load existing summary
    const loadSummary = async () => {
      try {
        // First, try to find summary by report_id
        const response = await fetch(`${getApiUrl()}/report-summaries?report_id=${reportId}`, {
          method: "GET",
          headers: getAuthHeaders(),
        });

        if (response.ok) {
          const data = await response.json();
          if (data && data.length > 0) {
            const summary = data[0];
            setSummaryId(summary.id);
            setContent(summary.content || defaultContent);
            if (summary.updater) {
              setLastUpdated({
                user: summary.updater.name,
                date: new Date(summary.updated_at).toLocaleString(),
              });
            } else if (summary.creator) {
              setLastUpdated({
                user: summary.creator.name,
                date: new Date(summary.created_at).toLocaleString(),
              });
            }
          } else {
            setContent(defaultContent);
          }
        } else {
          setContent(defaultContent);
        }
      } catch (error) {
        console.error("Error loading summary:", error);
        setContent(defaultContent);
      } finally {
        setLoading(false);
      }
    };

    loadSummary();
  }, [reportId, navigate, defaultContent]);
    
  const handleContentChange = (value: string) => {
    setContent(value);
  };

  const handleRewriteWithAI = async () => {
    if (!content || !reportId) return;
    
    setAiRewriting(true);
    setShowAiResponse(false);
    setAiResponse('');
    
    try {
      const apiUrl = getApiUrl();
      const token = getAuthToken();
      
      // Strip HTML tags for the prompt
      const textContent = content.replace(/<[^>]*>/g, '').trim();
      
      const response = await fetch(`${apiUrl}/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': token ? `Bearer ${token}` : '',
          'Accept': 'text/event-stream',
        },
        body: JSON.stringify({
          message: `Rewrite the following summary text to be professional, clear, and suitable for an energy audit report. Keep it simple and direct. Maintain all key information and technical details. Use plain text only, no special formatting characters:\n\n${textContent}`,
          report_id: parseInt(reportId),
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
              const data = line.substring(6).trim();
              
              if (data === '[DONE]') {
                continue;
              }
              
              if (data) {
                try {
                  const parsed = JSON.parse(data);
                  
                  if (parsed.content) {
                    aiText += parsed.content;
                    setAiResponse(aiText);
                  } else if (parsed.error) {
                    throw new Error(parsed.error);
                  }
                } catch (e) {
                  console.warn('Failed to parse SSE data:', data, e);
                }
              }
            }
          }
        }
        
        if (buffer.trim()) {
          const data = buffer.substring(6).trim();
          if (data && data !== '[DONE]') {
            try {
              const parsed = JSON.parse(data);
              if (parsed.content) {
                aiText += parsed.content;
                setAiResponse(aiText);
              }
            } catch (e) {
              console.warn('Failed to parse remaining buffer:', data, e);
            }
          }
        }
      }
      
      setShowAiResponse(true);
    } catch (error: any) {
      console.error('Error rewriting with AI:', error);
      showNotification('Failed to rewrite with AI. Please try again.', 'error');
    } finally {
      setAiRewriting(false);
    }
  };

  const handleApplyAiResponse = () => {
    if (aiResponse) {
      setContent(aiResponse);
      setShowAiResponse(false);
      setAiResponse('');
      showNotification('AI rewrite applied successfully', 'success');
    }
  };

  const handleDiscardAiResponse = () => {
    setShowAiResponse(false);
    setAiResponse('');
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    
    try {
      const url = summaryId 
        ? `${getApiUrl()}/report-summaries/${summaryId}`
        : `${getApiUrl()}/report-summaries`;
      const method = summaryId ? 'PUT' : 'POST';
      
      const response = await fetch(url, {
        method,
        headers: getAuthHeaders(),
        body: JSON.stringify({
          report_id: reportId,
          content,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to save summary');
      }

      const data = await response.json();
      if (data.updater) {
        setLastUpdated({
          user: data.updater.name,
          date: new Date(data.updated_at).toLocaleString(),
        });
      }
      
      showNotification(summaryId ? 'Summary updated successfully' : 'Summary added successfully', 'success');
      if (!summaryId) {
        setSummaryId(data.id);
      }
      // Navigate to next step after successful save
      navigate(`/add-introduction-report/${reportId}`);
    } catch (error) {
      console.error("Error saving summary:", error);
      showNotification('Error saving summary', 'error');
    }
  };

  if (loading) {
    return <div className="p-4">Loading...</div>;
  }

  return (
    <div className="p-4">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
        <h2 className="text-lg font-bold">{summaryId ? 'Edit Summary' : 'Add Summary'} for Report #{reportId}</h2>
        {lastUpdated && (
          <div style={{ fontSize: "14px", color: "#666" }}>
            Last updated by <strong>{lastUpdated.user}</strong> on {lastUpdated.date}
          </div>
        )}
      </div>
      <form onSubmit={handleSubmit}>
        <div className="mb-4">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <label htmlFor="content" className="block text-sm font-medium">Summary Content</label>
            {content && content.trim().length > 0 && (
              <button
                type="button"
                onClick={handleRewriteWithAI}
                disabled={aiRewriting}
                className="px-4 py-2 bg-purple-600 hover:bg-purple-700 disabled:bg-purple-400 text-white rounded transition-colors text-sm font-medium"
              >
                {aiRewriting ? 'Rewriting with AI...' : 'Rewrite using AI'}
              </button>
            )}
          </div>
          <div style={{ display: 'flex', gap: '20px', alignItems: 'flex-start' }}>
            <div style={{ flex: showAiResponse && aiResponse ? '1' : '1', width: showAiResponse && aiResponse ? '50%' : '100%' }}>
              <ReactQuill
                theme="snow"
                value={content}
                onChange={handleContentChange}
                placeholder="Write the report summary with styling..."
                className="bg-white"
              />
            </div>
            
            {/* AI Response Display - Beside the editor */}
            {showAiResponse && aiResponse && (
              <div style={{
                flex: '1',
                width: '50%',
                padding: '16px',
                backgroundColor: '#f0f9ff',
                border: '1px solid #bae6fd',
                borderRadius: '8px',
                display: 'flex',
                flexDirection: 'column'
              }}>
                <h3 style={{ fontSize: '14px', fontWeight: 600, color: '#0369a1', marginBottom: '12px' }}>
                  AI Rewritten Summary:
                </h3>
                <div 
                  style={{
                    flex: 1,
                    padding: '12px',
                    backgroundColor: '#ffffff',
                    border: '1px solid #e5e7eb',
                    borderRadius: '6px',
                    minHeight: '300px',
                    maxHeight: '500px',
                    overflowY: 'auto',
                    marginBottom: '12px'
                  }}
                  dangerouslySetInnerHTML={{ __html: aiResponse }}
                />
                <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    onClick={handleDiscardAiResponse}
                    className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-700 rounded transition-colors text-sm font-medium"
                  >
                    Discard
                  </button>
                  <button
                    type="button"
                    onClick={handleApplyAiResponse}
                    className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded transition-colors text-sm font-medium"
                  >
                    Apply
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
        <div style={{ display: "flex", gap: "10px", marginTop: "20px" }}>
          <button 
            type="button"
            onClick={()=>{navigate(`/add-abbreviations-report/${reportId}`)}} 
            className="bg-red-600 hover:bg-red-700 p-2 text-white rounded transition-colors"
          >
            Previous Step
          </button>
          <button type="submit" className="p-2 bg-blue-600 hover:bg-blue-700 text-white rounded transition-colors">
            Save & Next Step
          </button>
        </div>
      </form>
    </div>
  );
};

export default SummaryForm;
