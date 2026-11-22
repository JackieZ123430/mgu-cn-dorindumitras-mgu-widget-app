'use strict';
var targets=require('./src/targets');
function Bridge(options){this.read=options.read;this.run=options.run;this.pending=null;this.target=null;this.last=null;this.error=null;this.hints=new Map();}
Bridge.prototype.list=function(language){return this.read(language);};
Bridge.prototype.status=function(){return{version:'0.2.9',phase:this.pending?'launching':this.error?'error':this.last?'opened':'idle',target:this.target,lastError:this.error,lastResult:this.last};};
Bridge.prototype.launch=function(key,language){
    key=targets.selection(key);
    return this.launchApp(key.appId,language,key);
};
Bridge.prototype.launchApp=function(appId,language,key){
    var self=this;
    if(self.pending){if(self.target===appId)return self.pending;return Promise.reject(targets.error('BUSY'));}
    var apps=self.read(language).apps.filter(function(app){return app.localOnly===true&&app.appId===appId;});
    if(!apps.length)throw targets.error('APP_MISSING');
    if(apps.length!==1)throw targets.error('APP_AMBIGUOUS');
    if(!key)key=targets.selection({appId:appId,entryName:apps[0].entries[0].name});
    var found=targets.resolve(apps,key,'dorin_mguhome');
    self.target=found.appId;self.error=null;self.last=null;
    var previous=self.hints.get(found.appId);
    var hint=previous&&previous.uuid===found.applicationUuid&&previous.version===found.version?previous.instance:null;
    self.pending=Promise.resolve().then(function(){return self.run(key,hint);}).then(function(result){
        self.last=result;
        if(!result.worker||!result.worker.ok)self.error=result.worker&&result.worker.error||'OPEN_UNCONFIRMED';
        var opened=result.worker&&result.worker.activation;
        if(!self.error&&opened&&/^RemoteHmiApplicationInst[0-9]+$/.test(opened.instance)){
            self.hints.set(found.appId,{uuid:found.applicationUuid,version:found.version,instance:opened.instance});
        }else if(self.error)self.hints.delete(found.appId);
        return self.status();
    },function(e){self.hints.delete(found.appId);self.error=e.code||e.message;return self.status();}).then(function(){self.pending=null;return self.status();});
    return self.pending;
};
module.exports=Bridge;
