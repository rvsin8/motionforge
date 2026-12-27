import React from 'react';
import {createRoot} from 'react-dom/client';
import {App} from './App';
import {recordError} from './io/diagnostics';
import './styles.css';
import './workbench.css';
import './palette.css';
import './clean.css';
import './typography.css';
import './phase.css';
import './review.css';
import './introduction.css';
import './contact-score.css';
import './studio.css';
class ErrorBoundary extends React.Component<{children:React.ReactNode},{message:string}>{
  state={message:''};
  static getDerivedStateFromError(error:Error){return {message:error.message};}
  componentDidCatch(error:Error){recordError(error,'render');}
  render(){return this.state.message?<main className="fatal-error"><h1>The workbench needs to reload.</h1><p>{this.state.message}</p><button onClick={()=>location.reload()}>Reload workbench</button><p>Your source asset and saved revisions remain in local project storage.</p></main>:this.props.children;}
}
window.addEventListener('error',event=>recordError(event.message,'window'));
window.addEventListener('unhandledrejection',event=>recordError(event.reason,'promise'));
createRoot(document.getElementById('root')!).render(<ErrorBoundary><App/></ErrorBoundary>);
