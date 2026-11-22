'use strict';
// Root-side, read-only adapter for MainApp's authoritative app registry.
// An unregistered oap_<uid> directory is never a launch destination.
var fs=require('fs'),path=require('path'),targets=require('./targets');
var ID=/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/;
var UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function within(file,root){var real=fs.realpathSync(file);return real.indexOf(root+path.sep)===0;}
function readJson(file,root){
    if(!within(file,root))throw targets.error('PATH_OUTSIDE_APP');
    var fd;
    try{
        fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
        var stat=fs.fstatSync(fd);if(!stat.isFile()||stat.size>262144)throw targets.error('INVALID_FILE');
        var data=Buffer.alloc(stat.size),offset=0;
        while(offset<data.length){var got=fs.readSync(fd,data,offset,data.length-offset,offset);if(!got)throw targets.error('SHORT_READ');offset+=got;}
        return JSON.parse(data.toString('utf8'));
    }finally{if(fd!==undefined)fs.closeSync(fd);}
}
function optionalJson(file,root){try{return readJson(file,root);}catch(e){if(e.code==='ENOENT')return null;throw e;}}
function text(value){return typeof value==='string'&&value.length<=256&&!/[\x00-\x1f\x7f]/.test(value)?value:null;}
function publicEntry(entry){
    return entry&&entry.isGroupHeader!==true&&(entry.private===false||entry.private==null);
}
function list(options){
    options=options||{};
    var root=fs.realpathSync(options.root||'/var/opt/public/oap');
    var registry=path.join(root,'oap_12201/data/apps');
    var locale=/^[a-z]{2}_[A-Z]{2}$/.test(options.language||'')?options.language:'en_GB';
    var result={apps:[],unsupported:[],issues:[]},records=[];
    fs.readdirSync(registry).sort().filter(function(name){return name.endsWith('.json')&&ID.test(name.slice(0,-5));}).slice(0,256).forEach(function(name){
        var appId=name.slice(0,-5);
        try{
            var record=readJson(path.join(registry,name),root);
            if(!Number.isInteger(record.userId)||record.userId<12203||record.userId>65534)throw targets.error('INVALID_UID');
            records.push({appId:appId,uid:record.userId});
        }catch(e){result.issues.push({appId:appId,code:e.code||'INVALID_REGISTRY_RECORD'});}
    });
    records.forEach(function(record){
        var appId=record.appId;
        try{
            if(appId===options.ownId)return;
            if(records.filter(function(other){return other.uid===record.uid;}).length!==1)throw targets.error('DUPLICATE_UID');
            var home=path.join(root,'oap_'+record.uid),st=fs.lstatSync(home);
            if(!st.isDirectory()||st.isSymbolicLink())throw targets.error('INVALID_APP_DIRECTORY');
            home=fs.realpathSync(home);
            var pkg=readJson(path.join(home,'source/package.json'),home);
            if(pkg.name!==appId)throw targets.error('PACKAGE_ID_MISMATCH');
            var descriptor=readJson(path.join(home,'rhmiData/application.json'),home),app=descriptor.application;
            if(!app||app.type!=='OnlineApp'||!UUID.test(app.uuid||''))throw targets.error('NO_ONLINE_APP');
            var entries=app.entryPoints;
            if(!Array.isArray(entries)||!entries.length)throw targets.error('NO_ENTRY_POINT');
            var publicEntries=entries.filter(publicEntry);
            if(!publicEntries.length)throw targets.error('ENTRY_NOT_PUBLIC');
            if(publicEntries.length!==1){result.unsupported.push({appId:appId,reason:'MULTIPLE_ENTRY_POINTS'});return;}
            var entry=publicEntries[0];
            // Installed BMW descriptors use false, null or an omitted flag
            // for public entries. Explicit private entries remain excluded.
            // Some Store packages omit the optional entry name. A stable
            // single-entry key resolves its current UUID on every launch.
            var entryName=entry.name===undefined||entry.name===null||entry.name===''?'@single':entry.name;
            targets.selection({appId:appId,entryName:entryName});
            if(!UUID.test(entry.uuid||''))throw targets.error('INVALID_ENTRY_UUID');
            var strings=optionalJson(path.join(home,'rhmiData/strings/'+locale+'.json'),home);
            if((!strings||!text(strings[entry.textId]))&&locale!=='en_GB')strings=optionalJson(path.join(home,'rhmiData/strings/en_GB.json'),home);
            var title=strings&&text(strings[entry.textId])||text(pkg.title)||appId;
            var nativeWidget=optionalJson(path.join(home,'rhmiDataStartWidget/application.json'),home);
            var widget=pkg.mguHomeWidget;
            var summary=widget&&(text(widget.summary)||text(widget.summary&&widget.summary[locale])||text(widget.summary&&widget.summary.en_GB));
            result.apps.push({appId:appId,title:title,version:text(pkg.version),userId:record.uid,applicationUuid:app.uuid.toLowerCase(),
                localOnly:pkg.mguLocalOnly===true,nativeWidget:!!(nativeWidget&&nativeWidget.application&&nativeWidget.application.type==='StartWidget'),
                entries:[{name:entryName,uuid:entry.uuid.toLowerCase(),icon:text(entry.icon)}],
                description:text(pkg.description),widgetSummary:summary||null,widgetSnapshot:!!(widget&&widget.snapshot===true)});
        }catch(e){result.issues.push({appId:appId,code:e.code||'INVALID_APP_METADATA'});}
    });
    return result;
}
module.exports={list:list};
