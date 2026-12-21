// Print failures immediately, including when a later browser process is interrupted.
module.exports=class EvidenceReporter{
 counts={};
 onBegin(_config,suite){console.log(`Running ${suite.allTests().length} browser cases`);}
 onTestEnd(test,result){this.counts[result.status]=(this.counts[result.status]??0)+1;console.log(`${result.status}: ${test.titlePath().join(' / ')} (${result.duration}ms)`);for(const e of result.errors??[])console.log(e.stack??e.message??String(e));}
 onEnd(result){console.log(JSON.stringify({status:result.status,counts:this.counts}));}
};
