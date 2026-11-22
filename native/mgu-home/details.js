'use strict';

var fs=require('fs'),path=require('path');

var summaries={
    brake_test:['Distanta de franare','Braking distance'],
    car_vitals:['Motor si anvelope','Engine and tyres'],
    draggy:['Timpi de acceleratie','Acceleration times'],
    dtc_scanner:['Memorie erori','Fault memory'],
    dyno:['Putere si cuplu','Power and torque'],
    gforce:['Acceleratie laterala','Cornering forces'],
    iteriodev_seats:['Pozitii scaune','Seat positions'],
    iteriodev_tailscale:['Stare conexiune','Connection status'],
    iteriodev_turnview:['Vizualizare viraje','Turn view'],
    jap_ridetube:['Videoclipuri','Videos'],
    live_adjustments:['Configurare motor','Engine configuration'],
    'oap-driverecorder-next':['Inregistrari de drum','Driving recordings'],
    redline:['Turometru si schimbare treapta','Tachometer and shift lights'],
    robertn_store:['Aplicatii si actualizari','Apps and updates'],
    robertn_waze_cluster:['Navigatie pe bord','Cluster navigation'],
    service:['Revizii si termene','Service due dates'],
    warmup:['Ulei si lichid de racire','Oil and coolant warm-up']
};

function read(home,name,max){
    var data=path.join(home,'data'),file=path.join(data,name),fd;
    try{
        if(fs.realpathSync(data)!==data)return null;
        fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
        var st=fs.fstatSync(fd);
        if(!st.isFile()||st.size>max)return null;
        var buffer=Buffer.alloc(st.size),offset=0;
        while(offset<buffer.length){
            var count=fs.readSync(fd,buffer,offset,buffer.length-offset,offset);
            if(!count)return null;
            offset+=count;
        }
        return JSON.parse(buffer.toString('utf8'));
    }catch(error){
        return null;
    }finally{
        if(fd!==undefined)fs.closeSync(fd);
    }
}

function metric(value,min,max){
    return typeof value==='number'&&Number.isFinite(value)&&value>=min&&value<=max;
}

var saved={
    gforce:{file:'gforce_records.json',render:function(data,ro){
        var peak=data.comb&&data.comb.v;
        if(metric(peak,0.01,4.3))return (ro?'Record ': 'Best ')+peak.toFixed(2)+' g';
    }},
    dyno:{file:'dyno_runs.json',render:function(data,ro){
        var last=Array.isArray(data.runs)&&data.runs[0];
        if(last&&metric(last.peakP,100,2000000)&&metric(last.peakT,0,5000))return (ro?'Ultim: ':'Last: ')+Math.round(last.peakP/1000)+' kW / '+Math.round(last.peakT)+' Nm';
    }},
    brake_test:{file:'brake_runs.json',render:function(data,ro){
        var last=Array.isArray(data.runs)&&data.runs[0];
        if(!last||!last.result)return null;
        var key=['100-0','60-0mph','200-0','100-0mph'].find(function(k){return last.result[k]&&metric(last.result[k].m,0.01,1000);});
        if(key)return (ro?'Ultim: ':'Last: ')+key.replace('mph',' mph')+' / '+last.result[key].m.toFixed(1)+' m';
    }},
    dtc_scanner:{file:'last_scan.json',render:function(data,ro){
        if(data.demo!==false||!Array.isArray(data.ecus)||!data.ecus.length||data.ecus.some(function(ecu){return !ecu||!Array.isArray(ecu.dtcs);}))return null;
        var count=data.ecus.reduce(function(total,ecu){return total+ecu.dtcs.length;},0);
        return (ro?'Ultima scanare: ':'Last scan: ')+count+(ro?' coduri':' codes');
    }},
    warmup:{file:'settings.json',render:function(data,ro){
        var counters=data.coldStarts;
        if(counters&&Number.isInteger(counters.cold)&&metric(counters.cold,0,1000000))return (ro?'Porniri la rece: ':'Cold starts: ')+counters.cold;
    }}
};

function compact(value){
    if(typeof value!=='string')return '';
    var clean=value.replace(/[\x00-\x1f\x7f]/g,' ').replace(/\s+/g,' ').trim();
    return clean.length<=34?clean:clean.slice(0,31).trim()+'...';
}

function detail(root,app,language,now){
    if(!Number.isInteger(app.userId)||app.userId<12203||app.userId>65534)return '';
    var ro=language==='ro_RO',home=path.join(root,'oap_'+app.userId);
    try{if(fs.realpathSync(home)!==home)return '';}catch(error){return '';}
    if(app.widgetSnapshot){
        var snapshot=read(home,'mgu-home-widget.json',4096);
        if(snapshot&&snapshot.schema===1&&metric(snapshot.expiresAt,now,now+86400000)){
            var value=snapshot.text;
            var line=compact(typeof value==='string'?value:value&&(value[language]||value.en_GB));
            if(line)return line;
        }
    }
    var adapter=Object.prototype.hasOwnProperty.call(saved,app.appId)&&saved[app.appId];
    if(adapter){
        var data=read(home,adapter.file,262144);
        var record=data&&adapter.render(data,ro);
        if(record)return compact(record);
    }
    var fallback=Object.prototype.hasOwnProperty.call(summaries,app.appId)&&summaries[app.appId];
    return compact(app.widgetSummary||(fallback&&fallback[ro?0:1])||app.description);
}

module.exports={detail:detail};
