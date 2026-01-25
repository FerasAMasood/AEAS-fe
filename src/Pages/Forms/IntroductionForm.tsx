import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import ReactQuill from 'react-quill';
import 'react-quill/dist/quill.snow.css';
import { getAuthHeaders, getAuthToken } from '../../utils/auth';
import { useNotification } from '../../contexts/NotificationContext';
import { getApiUrl } from '../../utils/apiConfig';

interface IntroductionFormProps {}
const IntroductionForm: React.FC<IntroductionFormProps> = () => {
    const { id : reportId} = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { showNotification } = useNotification();
  
  const [content, setContent] = useState<string>('');
  const [introductionId, setIntroductionId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<{ user: string; date: string } | null>(null);
  const [aiRewriting, setAiRewriting] = useState(false);
  const [aiResponse, setAiResponse] = useState<string>('');
  const [showAiResponse, setShowAiResponse] = useState(false);

  const defaultContent = `Energy audit (EA) is the process of evaluating energy consumption in a specific facility to discover the causes of wasting electrical energy. It involves identifying opportunities to save energy and providing recommendations to improve energy efficiency and reducing losses in terms of electrical energy. Additionally, energy audits explore the possibility of applying energy saving technologies, appliances and equipment, thus decreasing costs on the energy consumers and increasing their awareness about how to rationalizing electricity consumption and efficient use of energy. Energy audits contribute to environmental sustainability by reducing carbon emissions and harmful gases.
 An energy audit (EA) conducted for [property_name], which is located in [property_address], The audit was conducted by [auditor_name]. 
Before the site visit, we were provided with essential information by the property owner, such as Such as electrical bills for the last three years, fuel consumption, number of air conditioners and their capacity in tons, type of lighting LED/fluorescent, etc.
A comprehensive tour of the building was conducted, and the data collection process began. All possible information about the building's systems and electrical devices was gathered, and the necessary notes were taken. For the lighting system, a LUX meter was used, and in each room, the number of lighting units was recorded, along with their type, wattage, operating time and any faulty units. Regarding the cooling and heating system, the number of air conditioners and their capacity in tons were noted with operating time and any faulty units. A device was used to measure the temperature and humidity in each room to determine if the environment was suitable for the comfort zone of the staff and patients. Additionally, all electrical devices were surveyed as much as possible with their nameplates and necessary information about it collected. By the end of the visit, a clear understanding was formed regarding the systems with the highest electricity consumption and potential energy-saving opportunities.
After completing the data collection, the analysis of the electricity bills began, and the data obtained during the field visit was organized into a table to identify the necessary useful information. Each system (lighting, air conditioners, and electrical appliances) was analyzed separately to determine its total consumption and achieve an energy balance. Upon finishing the data analysis, energy-saving opportunities were identified, and financial calculations along with the savings percentage for each opportunity were conducted.
`;

  useEffect(() => {
    if (!reportId) {
      console.error("Report ID is required to add an introduction.");
      navigate("/");
      return;
    }

    // Load report data and existing introduction
    const loadData = async () => {
      try {
        // Load report data first
        const reportResponse = await fetch(`${getApiUrl()}/reports/${reportId}`, {
          method: "GET",
          headers: getAuthHeaders(),
        });

        if (reportResponse.ok) {
          const reportData = await reportResponse.json();
          let filledData = defaultContent.replace('[property_name]', reportData.property?.property_name || '[property_name]');
          filledData = filledData.replace('[property_address]', reportData.property?.property_address || '[property_address]');
          filledData = filledData.replace('[auditor_name]', reportData.auditor_name || '[auditor_name]');
          
          // Try to load existing introduction
          const introResponse = await fetch(`${getApiUrl()}/report-introductions/${reportId}`, {
            method: "GET",
            headers: getAuthHeaders(),
          });

          if (introResponse.ok) {
            const introData = await introResponse.json();
            setIntroductionId(introData.id);
            setContent(introData.content || filledData);
            if (introData.updater) {
              setLastUpdated({
                user: introData.updater.name,
                date: new Date(introData.updated_at).toLocaleString(),
              });
            } else if (introData.creator) {
              setLastUpdated({
                user: introData.creator.name,
                date: new Date(introData.created_at).toLocaleString(),
              });
            }
          } else {
            setContent(filledData);
          }
        } else {
          setContent(defaultContent);
        }
      } catch (error) {
        console.error("Error loading data:", error);
        setContent(defaultContent);
      } finally {
        setLoading(false);
      }
    };

    loadData();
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
          message: `Rewrite the following introduction text to be professional, clear, and suitable for an energy audit report. Keep it simple and direct. Maintain all key information and technical details. Use plain text only, no special formatting characters:\n\n${textContent}`,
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
      const url = introductionId
        ? `${getApiUrl()}/report-introductions/${introductionId}`
        : `${getApiUrl()}/report-introductions`;
      const method = introductionId ? 'PUT' : 'POST';
      
      const response = await fetch(url, {
        method,
        headers: getAuthHeaders(),
        body: JSON.stringify({
          report_id: reportId,
          content,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to save introduction');
      }

      const data = await response.json();
      if (data.updater) {
        setLastUpdated({
          user: data.updater.name,
          date: new Date(data.updated_at).toLocaleString(),
        });
      }
      
      if (!introductionId) {
        setIntroductionId(data.id);
      }
      
      showNotification(introductionId ? 'Introduction updated successfully' : 'Introduction added successfully', 'success');
      navigate(`/reports/report-builder/${reportId}`);
    } catch (error) {
      console.error("Error saving introduction:", error);
      showNotification('Error saving introduction', 'error');
    }
  };

  if (loading) {
    return <div className="p-4">Loading...</div>;
  }

  return (
    <div className="p-4">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
        <h2 className="text-lg font-bold">{introductionId ? 'Edit Introduction' : 'Add Introduction'} for Report #{reportId}</h2>
        {lastUpdated && (
          <div style={{ fontSize: "14px", color: "#666" }}>
            Last updated by <strong>{lastUpdated.user}</strong> on {lastUpdated.date}
          </div>
        )}
      </div>
      
      <form onSubmit={handleSubmit}>
        <div className="mb-4">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <label htmlFor="content" className="block text-sm font-medium">Introduction Content</label>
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
                placeholder="Write the report introduction with styling..."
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
                  AI Rewritten Introduction:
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

        <button type="submit" className="mt-4 p-2 bg-blue-600 hover:bg-blue-700 text-white rounded transition-colors">
          Save Introduction
        </button>
      </form>
    </div>
  );
};

export default IntroductionForm;
