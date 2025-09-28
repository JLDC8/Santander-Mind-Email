import React, { useState, useEffect, useCallback, DragEvent } from 'react';
import { createRoot } from 'react-dom/client';

// --- TYPE DEFINITIONS ---
interface Email {
    id: string;
    from: string;
    subject: string;
    date: string;
}

interface CategorizedEmails {
    [category: string]: Email[];
}

// --- API FUNCTIONS ---
const API_BASE_URL = 'http://127.0.0.1:5000';

async function fetchEmails(): Promise<Email[]> {
    const response = await fetch(`${API_BASE_URL}/get-emails`);
    if (!response.ok) {
        throw new Error('Failed to fetch emails');
    }
    return response.json();
}

async function fetchEmailBody(id: string): Promise<string> {
    const response = await fetch(`${API_BASE_URL}/get-email-body/${id}`);
    if (!response.ok) {
        throw new Error('Failed to fetch email body');
    }
    const data = await response.json();
    return data.body;
}

// --- COMPONENTS ---

const EmailBall: React.FC<{ email: Email; onDragStart: (e: DragEvent<HTMLDivElement>) => void; onClick: () => void; }> = ({ email, onDragStart, onClick }) => {
    const [isDragging, setIsDragging] = useState(false);

    const handleDragStart = (e: DragEvent<HTMLDivElement>) => {
        setIsDragging(true);
        onDragStart(e);
    };

    const handleDragEnd = () => {
        setIsDragging(false);
    };
    
    const senderInitial = email.from ? email.from.charAt(0).toUpperCase() : '?';

    return (
        <div
            className={`email-ball ${isDragging ? 'dragging' : ''}`}
            draggable="true"
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
            onClick={onClick}
            aria-label={`Email from ${email.from} with subject ${email.subject}`}
        >
            <div className="email-sender-initial">{senderInitial}</div>
            <span className="email-subject">{email.subject}</span>
        </div>
    );
};

const DropZone: React.FC<{ title: string; emails: Email[]; onDrop: (e: DragEvent<HTMLDivElement>) => void; onEmailClick: (id: string) => void; onDragStart: (e: DragEvent, email: Email) => void;}> = ({ title, emails, onDrop, onEmailClick, onDragStart }) => {
    const [isDragOver, setIsDragOver] = useState(false);

    const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        setIsDragOver(true);
    };

    const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        setIsDragOver(false);
    };

    const handleDrop = (e: DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        setIsDragOver(false);
        onDrop(e);
    };

    return (
        <div 
            className={`drop-zone ${isDragOver ? 'drag-over' : ''}`}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
        >
            <h3>{title}</h3>
            <div className="email-list-container">
                {emails.map(email => (
                    <EmailBall 
                        key={email.id} 
                        email={email} 
                        onClick={() => onEmailClick(email.id)}
                        onDragStart={(e) => onDragStart(e, email)}
                    />
                ))}
            </div>
        </div>
    );
};


const EmailModal: React.FC<{ email: Email & { body?: string }; onClose: () => void; isLoading: boolean }> = ({ email, onClose, isLoading }) => {
    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()}>
                <button className="modal-close-button" onClick={onClose} aria-label="Close modal">&times;</button>
                <div className="modal-header">
                    <h2>{email.subject}</h2>
                    <p>From: {email.from} | Date: {email.date}</p>
                </div>
                <div className="modal-body">
                    {isLoading ? (
                        <div className="loading-indicator">Loading email content...</div>
                    ) : (
                        <iframe srcDoc={email.body || ''} title="Email Content" />
                    )}
                </div>
            </div>
        </div>
    );
};


const App: React.FC = () => {
    const [inboxEmails, setInboxEmails] = useState<Email[]>([]);
    const [topics, setTopics] = useState<CategorizedEmails>({
        'Project Phoenix': [],
        'General Inquiry': [],
        'Internal Memos': [],
    });
    const [tasks, setTasks] = useState<CategorizedEmails>({
        'To Do': [],
        'Follow Up': [],
        'Awaiting Response': [],
    });
    const [selectedEmail, setSelectedEmail] = useState<(Email & { body?: string }) | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isModalLoading, setIsModalLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const loadEmails = async () => {
            try {
                setError(null);
                setIsLoading(true);
                const emails = await fetchEmails();
                setInboxEmails(emails);
            } catch (err) {
                setError('Could not connect to the local email server. Please ensure it is running.');
                console.error(err);
            } finally {
                setIsLoading(false);
            }
        };
        loadEmails();
    }, []);

    const findEmailAndSource = (emailId: string): {email: Email, source: 'inbox' | 'topic' | 'task', category?: string} | null => {
        let email = inboxEmails.find(e => e.id === emailId);
        if (email) return { email, source: 'inbox' };
        
        for(const category in topics) {
            email = topics[category].find(e => e.id === emailId);
            if (email) return { email, source: 'topic', category };
        }

        for(const category in tasks) {
            email = tasks[category].find(e => e.id === emailId);
            if (email) return { email, source: 'task', category };
        }

        return null;
    }

    const handleEmailClick = async (emailId: string) => {
        setIsModalLoading(true);
        const emailData = findEmailAndSource(emailId);
        if (!emailData) return;

        setSelectedEmail(emailData.email);
        try {
            const body = await fetchEmailBody(emailId);
            setSelectedEmail({ ...emailData.email, body });
        } catch (err) {
            console.error(err);
            setSelectedEmail({ ...emailData.email, body: '<div>Error loading email content.</div>' });
        } finally {
            setIsModalLoading(false);
        }
    };

    const handleDragStart = (e: DragEvent, email: Email) => {
        e.dataTransfer.setData('application/json', JSON.stringify(email));
        e.dataTransfer.effectAllowed = 'move';
    };
    
    const handleDrop = (categoryType: 'topic' | 'task', categoryName: string) => (e: DragEvent) => {
        const emailDataString = e.dataTransfer.getData('application/json');
        if (!emailDataString) return;

        const droppedEmail: Email = JSON.parse(emailDataString);

        // Remove from original location
        setInboxEmails(prev => prev.filter(email => email.id !== droppedEmail.id));
        setTopics(prev => {
            const newTopics = {...prev};
            for (const key in newTopics) {
                newTopics[key] = newTopics[key].filter(email => email.id !== droppedEmail.id);
            }
            return newTopics;
        });
        setTasks(prev => {
            const newTasks = {...prev};
            for (const key in newTasks) {
                newTasks[key] = newTasks[key].filter(email => email.id !== droppedEmail.id);
            }
            return newTasks;
        });

        // Add to new location
        if (categoryType === 'topic') {
            setTopics(prev => ({
                ...prev,
                [categoryName]: [...prev[categoryName], droppedEmail]
            }));
        } else if (categoryType === 'task') {
            setTasks(prev => ({
                ...prev,
                [categoryName]: [...prev[categoryName], droppedEmail]
            }));
        }
    };
    
    // Handler to drop back to inbox
    const handleInboxDrop = (e: DragEvent) => {
         const emailDataString = e.dataTransfer.getData('application/json');
        if (!emailDataString) return;
        
        const droppedEmail: Email = JSON.parse(emailDataString);
        
        if (inboxEmails.some(e => e.id === droppedEmail.id)) return;

        setTopics(prev => {
            const newTopics = {...prev};
            for (const key in newTopics) {
                newTopics[key] = newTopics[key].filter(email => email.id !== droppedEmail.id);
            }
            return newTopics;
        });
        setTasks(prev => {
            const newTasks = {...prev};
            for (const key in newTasks) {
                newTasks[key] = newTasks[key].filter(email => email.id !== droppedEmail.id);
            }
            return newTasks;
        });

        setInboxEmails(prev => [...prev, droppedEmail]);
    };

    const [isInboxDragOver, setIsInboxDragOver] = useState(false);

    return (
        <>
            <header>Outlook Email Manager</header>
            <main>
                {isLoading ? (
                    <div className="loading-indicator">Fetching recent emails...</div>
                ) : error ? (
                    <div className="error-message">{error}</div>
                ) : (
                    <>
                        <div className="column">
                            <div className="column-header">
                                <h2 className="column-title">Inbox</h2>
                            </div>
                            <div 
                                className={`email-list-container drop-zone ${isInboxDragOver ? 'drag-over' : ''}`}
                                onDragOver={(e) => { e.preventDefault(); setIsInboxDragOver(true); }}
                                onDragLeave={(e) => { e.preventDefault(); setIsInboxDragOver(false); }}
                                onDrop={(e) => { handleInboxDrop(e); setIsInboxDragOver(false); }}
                            >
                                {inboxEmails.map(email => (
                                    <EmailBall 
                                        key={email.id} 
                                        email={email} 
                                        onClick={() => handleEmailClick(email.id)}
                                        onDragStart={(e) => handleDragStart(e, email)}
                                    />
                                ))}
                            </div>
                        </div>

                        <div className="column">
                            <div className="column-header"><h2 className="column-title">Topics</h2></div>
                            {Object.entries(topics).map(([title, emails]) => (
                                <DropZone
                                    key={title}
                                    title={title}
                                    emails={emails}
                                    onEmailClick={handleEmailClick}
                                    onDragStart={handleDragStart}
                                    onDrop={handleDrop('topic', title)}
                                />
                            ))}
                        </div>

                        <div className="column">
                             <div className="column-header"><h2 className="column-title">Tasks</h2></div>
                            {Object.entries(tasks).map(([title, emails]) => (
                                <DropZone
                                    key={title}
                                    title={title}
                                    emails={emails}
                                    onEmailClick={handleEmailClick}
                                    onDragStart={handleDragStart}
                                    onDrop={handleDrop('task', title)}
                                />
                            ))}
                        </div>
                    </>
                )}
            </main>
            {selectedEmail && (
                <EmailModal 
                    email={selectedEmail} 
                    onClose={() => setSelectedEmail(null)} 
                    isLoading={isModalLoading}
                />
            )}
        </>
    );
};

const container = document.getElementById('root');
if(container) {
    const root = createRoot(container);
    root.render(<App />);
}