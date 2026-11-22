'use strict';
var assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path');
var detail=require('../native/mgu-home/details').detail;
var root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'mgu-home-details-')));
var dir=path.join(root,'oap_12308','data'),now=Date.now();
fs.mkdirSync(dir,{recursive:true});
function save(name,data){fs.writeFileSync(path.join(dir,name),JSON.stringify(data));}
function line(id,fields){return detail(root,Object.assign({appId:id,userId:12308},fields),'ro_RO',now);}
try{
    save('gforce_records.json',{comb:{v:1.21}});
    save('dyno_runs.json',{runs:[{peakP:176220,peakT:414}]});
    save('brake_runs.json',{runs:[{result:{'100-0':{m:34.62}}}]});
    save('last_scan.json',{demo:false,ecus:[{dtcs:[{code:19},{code:20}]}]});
    save('settings.json',{coldStarts:{cold:8}});
    assert.strictEqual(line('gforce'),'Record 1.21 g');
    assert.strictEqual(line('dyno'),'Ultim: 176 kW / 414 Nm');
    assert.strictEqual(line('brake_test'),'Ultim: 100-0 / 34.6 m');
    assert.strictEqual(line('dtc_scanner'),'Ultima scanare: 2 coduri');
    assert.strictEqual(line('warmup'),'Porniri la rece: 8');
    save('last_scan.json',{demo:true,ecus:[{dtcs:[{code:99}]}]});
    assert.strictEqual(line('dtc_scanner'),'Memorie erori');
    var future={description:'Other app',widgetSummary:'Rezumat',widgetSnapshot:true};
    save('mgu-home-widget.json',{schema:1,expiresAt:now+60000,text:{ro_RO:'12 unitati'}});
    assert.strictEqual(line('future_app',future),'12 unitati');
    assert.strictEqual(line('future_app',{widgetSummary:'Rezumat'}),'Rezumat');
    save('mgu-home-widget.json',{schema:1,expiresAt:now-1,text:'Expirat'});
    assert.strictEqual(line('future_app',future),'Rezumat');
    assert.strictEqual(line('future_app',{description:'A very long description about functionality'}),'A very long description about f...');
    console.log('PASS: stored app measurements, localized snapshot, expiry, opt-in and fallback');
}finally{fs.rmSync(root,{recursive:true,force:true});}
