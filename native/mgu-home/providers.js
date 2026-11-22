'use strict';
var fs=require('fs'),path=require('path'),registry=require('./src/registry');
var FIRST=1000,LAST=1063;
function validate(state){
    if(!state||state.schema!==1||!Array.isArray(state.records))throw Error('INVALID_PROVIDER_STATE');
    var ids=new Set(),apps=new Set();
    state.records.forEach(function(r){
        if(typeof r.appId!=='string'||!(/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/).test(r.appId)||!Number.isInteger(r.componentId)||r.componentId<FIRST||r.componentId>LAST||ids.has(r.componentId)||apps.has(r.appId))throw Error('AMBIGUOUS_PROVIDER_STATE');
        ids.add(r.componentId);apps.add(r.appId);
    });return state;
}
function sync(previous,apps){
    validate(previous);var rows=previous.records.map(function(r){return Object.assign({},r,{available:false});}),used=new Set(rows.map(function(r){return r.componentId;}));
    var seen=new Set(),nativeCount=0,poolFull=false;
    apps.filter(function(a){return a.localOnly;}).forEach(function(a){
        if(seen.has(a.appId))throw Error('AMBIGUOUS_APP');seen.add(a.appId);
        var r=rows.find(function(x){return x.appId===a.appId;});
        if(a.nativeWidget)nativeCount++;
        if(!r&&a.nativeWidget)return;
        if(!r){var id=FIRST;while(used.has(id)&&id<=LAST)id++;if(id>LAST){poolFull=true;return;}r={appId:a.appId,componentId:id};rows.push(r);used.add(id);}
        r.title=a.title;r.entryName=a.entries[0].name;r.version=a.version;r.available=true;r.label=a.title+(a.nativeWidget?' (MGU widget app)':'');
    });
    return{schema:1,records:rows,nativeCount:nativeCount,localCount:seen.size,poolFull:poolFull};
}
function atomic(file,data,mode){
    try{if(fs.readFileSync(file).equals(Buffer.from(data)))return;}catch(e){if(e.code!=='ENOENT')throw e;}
    var temp=file+'.new',fd=fs.openSync(temp,fs.constants.O_WRONLY|fs.constants.O_CREAT|fs.constants.O_TRUNC|fs.constants.O_NOFOLLOW,mode);
    try{fs.writeFileSync(fd,data);fs.fchmodSync(fd,mode);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
    fs.renameSync(temp,file);
    var parent=fs.openSync(path.dirname(file),fs.constants.O_RDONLY);try{fs.fsyncSync(parent);}finally{fs.closeSync(parent);}
}
function within(file,root){if(fs.realpathSync(file).indexOf(root+path.sep)!==0)throw Error('PROVIDER_PATH');}
function readJson(file,root){within(file,root);var s=fs.lstatSync(file);if(!s.isFile()||s.isSymbolicLink()||s.size>524288)throw Error('PROVIDER_FILE_LIMIT');return JSON.parse(fs.readFileSync(file,'utf8'));}
function persistMetadata(root,uid,state,readIcon){
    var home=fs.realpathSync(path.join(root,'oap_'+uid));
    if(readJson(path.join(home,'source/package.json'),home).name!=='dorin_mguhome')throw Error('PROVIDER_OWNER');
    var dir=path.join(home,'rhmiDataStartWidget'),jsonFile=path.join(dir,'uiDescription/uiDescription.json'),xmlFile=path.join(dir,'uiDescription/application.xml');
    var ui=readJson(jsonFile,home),components=ui.containers['500'].components;
    within(xmlFile,home);var st=fs.lstatSync(xmlFile);if(!st.isFile()||st.isSymbolicLink()||st.size>131072)throw Error('PROVIDER_XML_LIMIT');
    var xml=fs.readFileSync(xmlFile,'utf8'),labels={};
    for(var id=FIRST;id<=LAST;id++){
        var c=components[String(id)],r=state.records.find(function(x){return x.componentId===id;});
        if(!c||c.type!=='startWidget'||c.name!=='DORIN_MGUHOME_PROVIDER_'+id)throw Error('PROVIDER_TEMPLATE_MISMATCH');
        // Allocated definitions remain registered while a target is updating
        // or unavailable. An ID is never redirected to another application.
        c.properties.Visible={value:r?1:0,type:'UInt'};
        // Enabled is unsupported for native StartWidget components. Remove
        // definitions left by 0.2.2 as well as omitting it in fresh packages.
        delete c.properties.Enabled;
        var sid='SID_MH_PROVIDER_'+id;
        c.cells=r?{
            Widget:{value:'LT_Table_OnlineApps_DriveRecorderWidget',type:'Text'},
            SelectionName:{value:sid,type:'StringId'},
            SelectionIcon:{value:'mgu_home_provider'+id+'.png',type:'ResourceId'}
        }:{};
        labels[sid]=r?r.label||r.title:'MGU widget app '+id;
        var re=new RegExp('(<component id="'+id+'" type="startWidget">)([\\s\\S]*?)(</component>)');
        var found=false;xml=xml.replace(re,function(all,open,body,close){found=true;body=body.replace(/\s*<property id="[12]" value="[01]"\/>/g,'').replace(/\s+$/,'');return open+body+'\n                <property id="2" value="'+(r?1:0)+'"/>\n            '+close;});
        if(!found)throw Error('PROVIDER_XML_MISMATCH');
        if(r&&r.available&&readIcon){try{
            var data=readIcon({appId:r.appId,entryName:r.entryName});
            if(data){var icon=path.join(dir,'resources','mgu_home_provider'+id+'.png');within(path.dirname(icon),home);atomic(icon,Buffer.from(data,'base64'),0o644);}
        }catch(e){/* retain the icon already owned by this definition */}}
    }
    var strings=path.join(dir,'strings');within(strings,home);
    var languages=fs.readdirSync(strings).filter(function(name){return /^[a-z]{2}_[A-Z]{2}\.json$/.test(name);});
    if(!languages.length)throw Error('PROVIDER_STRINGS_MISSING');
    languages.forEach(function(name){var file=path.join(strings,name),table=readJson(file,home);Object.keys(labels).forEach(function(key){table[key]=labels[key];});atomic(file,JSON.stringify(table,null,1)+'\n',0o644);});
    atomic(jsonFile,JSON.stringify(ui,null,1)+'\n',0o644);atomic(xmlFile,xml,0o644);
}
function Manager(options){
    this.root=options.root;this.directory=options.directory;this.read=options.read;this.uid=options.uid;this.icon=options.icon;
    if(!fs.existsSync(this.directory))fs.mkdirSync(this.directory,0o700);
    var st=fs.lstatSync(this.directory);if(!st.isDirectory()||st.isSymbolicLink()||st.uid!==process.getuid())throw Error('INVALID_PROVIDER_DIRECTORY');
    this.file=path.join(this.directory,'providers.json');this.language='en_GB';this.icons=Object.create(null);
    this.detail=options.detail;this.cache=null;this.persisted=null;
    try{this.state=validate(readJson(this.file,fs.realpathSync(this.directory)));}catch(e){if(e.code==='ENOENT')this.state={schema:1,records:[]};else throw e;}
}
Manager.prototype.refresh=function(language,force){
    if(typeof language==='string'&&/^[a-z]{2}_[A-Z]{2}$/.test(language))this.language=language;
    var time=Date.now();
    if(!force&&this.cache&&this.cache.language===this.language&&time-this.cache.time<1500)return this.cache.response;
    var current=this.read(this.language);this.state=sync(this.state,current.apps);
    var serialized=JSON.stringify(this.state,null,2)+'\n';
    atomic(this.file,serialized,0o600);
    var metadataError=null;
    var self=this;
    try{
        var uid=this.uid(),descriptor=path.join(this.root,'oap_'+uid,'rhmiDataStartWidget/uiDescription/uiDescription.json');
        function stamp(){
            var stat=fs.statSync(descriptor);
            return [uid,stat.ino,stat.mtimeMs,stat.size].join('|');
        }
        if(!this.persisted||this.persisted.state!==serialized||this.persisted.stamp!==stamp()){
            persistMetadata(this.root,uid,this.state,function(key){
                var row=self.state.records.find(function(r){return r.appId===key.appId;});
                var app=current.apps.find(function(a){return a.appId===key.appId;}),cache=self.icons[key.appId];
                if(!cache||cache.version!==row.version||cache.entryName!==row.entryName){
                    cache={version:row.version,entryName:row.entryName,data:self.icon(key,app)};
                    self.icons[key.appId]=cache;
                }
                return cache.data;
            });
            this.persisted={state:serialized,stamp:stamp()};
        }
    }catch(e){this.persisted=null;metadataError=e.code||e.message;}
    var apps=new Map(current.apps.map(function(app){return [app.appId,app];}));
    var rows=this.state.records.map(function(row){
        var app=apps.get(row.appId);
        return Object.assign({},row,{detail:app&&self.detail?self.detail(self.root,app,self.language,time):''});
    });
    var response=Object.assign({},this.state,{records:rows,language:this.language,metadataError:metadataError,unsupported:current.unsupported});
    this.cache={time:time,language:this.language,response:response};
    return response;
};
module.exports={Manager:Manager,sync:sync,validate:validate,persistMetadata:persistMetadata};
