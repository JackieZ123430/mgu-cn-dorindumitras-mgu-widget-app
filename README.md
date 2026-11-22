# MGU widget app

Lansează aplicațiile instalate din MGU Store prin widgeturi din selectorul Home al iDrive 7. Fiecare widget își păstrează propria aplicație. Dezvoltat de Dorin Dumitras.

## Instalare

În MGU Store, adaugă sursa GitHub `dorindumitras/mgu-widget-app` și alege canalul **Releases**. Dacă folosești o sursă URL, adaugă [catalogul MGU Store](https://github.com/dorindumitras/mgu-widget-app/releases/download/catalog/catalog.json).

Instalează **MGU widget app**. Catalogul declară dependențele **MGU widget app Service** și **mgu-deploy**. Deschide aplicația, actualizează lista și alege aplicația dorită în selectorul de widgeturi Home.

[Kit USB și pachete 0.2.9](https://github.com/dorindumitras/mgu-widget-app/releases/tag/v0.2.9) · [Instrucțiuni USB](TEST-PE-MGU.md)

## Compatibilitate 0.2.9

Aceasta este o versiune de test pentru **iDrive 7**, verificată pe un BMW G01. Lansarea este activată pentru profilul MainApp verificat. Un profil diferit produce `UNIT_PROFILE_CHANGED`. Seats 1.6.3 se închide la lansarea din widget, iar Hărți pe bord 0.6.12 pornește intermitent. Pentru aceste versiuni, aplicațiile pot fi deschise direct din **Toate aplicațiile**.

## English

Add **dorindumitras/mgu-widget-app** to MGU Store on the **Releases** channel and install **MGU widget app**. This is a test release for the verified iDrive 7 MainApp profile. Seats 1.6.3 closes during a widget launch. Maps on cluster 0.6.12 launches intermittently. Open those versions directly from **All apps**.

## Implementare

MGU widget app adaugă intrări separate pentru aplicațiile din Store în selectorul
original BMW al conținutului unui widget. Fiecare plasare pe Home are propria
alegere, păstrată de BMW.

Aplicațiile cu widget propriu rămân în selector prin integrarea lor existentă.
Pentru celelalte, MGU widget app oferă numele, pictograma și deschiderea aplicației.
Nu modifică pachetele aplicațiilor țintă și nu pretinde că oferă datele lor live.
Aplicația MGU widget app are numai un ecran de sincronizare și stare.

## Ce este verificat

Proba nativă pe unitate a identificat cauza versiunilor 0.2.0–0.2.2:
proprietatea Enabled nu este acceptată de StartWidget și face initialize să
returneze INAVLID_PARAMETER, cu starea ERROR. Visible=0 și Visible=1 sunt
acceptate. Definiția cu 64 de componente fără Enabled se încarcă. Versiunea
0.2.3 a eliminat Enabled din XML, JSON și actualizările live, inclusiv din
metadatele vechi. ID-urile și verificarea disponibilității la apăsare se păstrează.

Testul vizual 0.2.3 a arătat că Visible nu ascunde intrările din selector.
Din 0.2.4, sloturile nealocate rămân fără celulele Widget, SelectionName
și SelectionIcon. Acestea se publică numai pentru aplicații alocate, cu ID-uri
stabile. Sunt acceptate și entry point-uri unice fără nume, cu private omis
sau null; cele marcate explicit private rămân excluse. UUID-ul lor este citit
din nou la fiecare lansare, inclusiv după actualizarea aplicației țintă.

Citirea MainApp de pe unitatea utilizatorului confirmă enumerarea mai multor
componente StartWidget și rutarea evenimentelor după componentId și spawnId.
Metoda AppStart urmată de openState a fost confirmată fizic cu Ambient Drive.
Testele locale verifică două widgeturi cu același spawnId în componente diferite,
asocierea separată, actualizarea metadatelor și păstrarea ID-urilor după restart.

Pe 0.2.4, utilizatorul a confirmat apariția tuturor aplicațiilor instalate în
selector. Pe 0.2.5, RideTube s-a deschis în 4,1 secunde și în 0,75 secunde
la reapăsare. Citirile aplicației pot expira temporar și sunt repetate
în intervalul de confirmare. Comanda de deschidere se trimite o singură dată.
Rezultatul verifică UUID-ul aplicației și cere ca aceasta să rămână în
prim-plan cel puțin 800 ms. În testul Seats 1.6.3, iDrive a cerut oprirea
aplicației imediat după pornirea din widget. Dacă aplicația dispare în
acest interval, widgetul indică deschiderea din „Toate aplicațiile”.

Versiunea 0.2.9 mută descoperirea interfețelor RHMI în grupuri de maximum
opt operații simultane. Interfețele sunt pregătite înainte de cererea
de pornire. Se păstrează verificarea UUID-ului, intrarea aplicației și
intervalul de 800 ms. Jurnalul separă timpul de pregătire a serviciului,
confirmarea pornirii de către aplicație și prima apariție în prim-plan.
Numele și pictograma sunt actualizate. Identificatorii de instalare și
de widget rămân aceiași pentru a păstra asocierile la actualizare.

## Instalare de test

Urmează TEST-PE-MGU.md. Copiază mgu-repo din arhiva de test în rădăcina stickului.
MGU Store citește offline aplicația și serviciul ei, ambele la versiunea 0.2.9.
Nu este necesar să actualizezi aplicațiile țintă. Sursa USB folosește identitatea
github:dorindumitras/mgu-widget-app, cu instalare offline prin USB.

## Actualizări și identificatori

Serviciul consultă registrul curent MainApp, nu directoarele vechi rămase pe disc.
Include aplicațiile marcate de Store mguLocalOnly, cu o singură intrare publică,
numită sau fără nume (cheie internă @single).
Citește numele tradus al aplicației în limba iDrive, cu fallback en_GB.
MGU widget app pornește în fundal și sincronizează periodic aplicațiile eligibile,
chiar dacă niciun widget MGU widget app nu este plasat pe ecran. La apăsare,
serviciul rezolvă direct slotul și intrarea publică curentă. La a doua
lansare poate folosi instanța RHMI din lansarea anterioară după ce îi verifică
UUID-ul. Dacă instanța s-a schimbat, o caută din nou.

Există 64 de definiții rezervate în propriul pachet. Fiecare primește un UUID
stabil; asocierea appId–componentId se păstrează atomic și cu fsync în
/var/opt/dorin-mgu-home/state/providers.json, separat de fișierele versiunii.
Un ID alocat nu este refolosit pentru altă aplicație după dezinstalare. Dacă
aplicația lipsește temporar sau este dezinstalată, intrarea rămâne rezervată și
indisponibilă. Nu deschide în locul ei o altă aplicație.

Aplicațiile care au deja widget propriu nu primesc o copie la prima sincronizare.
Dacă o aplicație primește widget propriu într-un update ulterior, proxy-ul deja
alocat rămâne cu sufixul (MGU widget app), pentru păstrarea plasărilor existente.

## Serviciu și resurse

Serviciul rulează ca root pentru registrul MainApp și pentru interfețele de
lansare verificate. Socketul aparține UID-ului MGU widget app, cu mod 0600 într-un
director root 0711. UID-ul este regăsit după instalare și actualizare.
Serviciul scrie numai propriile asocieri și propriile resurse RHMI MGU widget app.
Actualizarea lor live este făcută de aplicație prin SDK. Datele aplicațiilor
țintă și MainApp rămân citite, fără modificări.

Worker-ul de lansare are un watchdog de 45 secunde și este restrâns la amprenta
MainApp din citirea verificată. Un MainApp schimbat produce UNIT_PROFILE_CHANGED.
Suportul altor versiuni ID7 trebuie verificat separat. Nu sunt incluse SDK BMW,
librării native, chei private, capturi sau artwork OEM.

Textele MGU widget app sunt românești pentru ro_RO și englezești pentru celelalte limbi.
Pictogramele PNG RGB/RGBA la 8 biți pot fi desenate în widgetul mare. Alte formate
folosesc ilustrația proprie; selectorul nativ primește în continuare PNG-ul original.

## Construire și teste

python3 tools/build.py generează pachetele, catalogul USB și sursa completă,
fără SDK pe calculator. MGU Store furnizează SDK-ul existent pe unitate.
python3 tools/test.py rulează cincisprezece suite locale, cu API-uri native simulate.
Numai testul IPC creează un socket temporar local. Nu execută operații pe MGU.

Licență MIT. Proveniența kitului este în NOTICE și LICENSE.kit.

## Corecția de pornire 0.2.1

Jurnalul de pe mașină a confirmat că Node 8 respinge GID -1 în chownSync.
Socketul primește acum grupul primar real al serviciului, root în unitatea
instalată. Rămâne privat, cu mod 0600 și proprietar UID-ul aplicației MGU widget app.
Testul IPC impune explicit validarea strictă UID/GID observată pe unitate.

La actualizarea unei instalări 0.2.0 care a încercat deja să deschidă socketul,
hook-ul de recuperare pornește numai propriul serviciu, dacă acesta este oprit.
Citește ca text semnătura defectului din versiunea veche și verifică socketul
root existent; nu execută versiunea veche. O instalare nouă păstrează politica
normală a installerului pentru recmgr și eventuala pornire la următorul boot.
Identificatorii furnizorilor și metoda de deschidere a aplicațiilor sunt păstrate.

## Afișarea în widget

Titlul și imaginea sunt păstrate între evenimentele Home. Se actualizează
doar celulele al căror conținut s-a schimbat. În widgeturile mari, imaginea
se publică când se schimbă pictograma sau este necesară o instanță nouă.

În locul versiunii, widgetul afișează un rezultat salvat când este disponibil.
Adaptorii includ numărul de porniri la rece (Warm-Up), recordul g (G-Force),
ultimul rezultat de putere și cuplu (Dyno), ultima distanță de frânare
(Brake Test) și numărul de coduri la ultima scanare reală (Fault Scanner).
Pentru celelalte aplicații, widgetul afișează o descriere scurtă.

O aplicație nouă poate publica date prin `mguHomeWidget` în package.json.
`summary` acceptă text sau un obiect cu chei de limbă, de exemplu `ro_RO`
și `en_GB`. Pentru valori care se schimbă, aplicația poate seta
`snapshot: true` și scrie atomic `data/mgu-home-widget.json` în propriul
director de date. Fișierul are maximum 4096 de octeți și următorul format.

```js
{ schema: 1, expiresAt: Date.now() + 60000, text: { ro_RO: '12 unitati', en_GB: '12 units' } }
```

Până la expirare, MGU widget app preia textul la sincronizarea periodică. O valoare
expirată revine la descriere. O aplicație cu widget BMW propriu poate afișa
în continuare datele live prin widgetul său.

## Legătura cu SDK-ul

Interfața HMI cere SelectionName în format Asset. Definițiile și actualizările
folosesc acum StringId cu chei predefinite pentru fiecare furnizor. SDK-ul le
rezolvă la handle-uri stabile; actualizarea numelui modifică textul din bundle,
fără să înlocuiască identitatea resursei. Toate limbile conțin cele 64 de chei.

SDK 26.23.1 de pe unitate expune createStartWidgetRhmiApplication. Adaptorul
recunoaște această metodă publică și varianta veche cu underscore. Se instalează
înainte de pornirea SDK, preia SEND_EVENTS și redă o singură dată evenimentele
inițiale. MainApp rămâne sursa evenimentelor widgeturilor, cu rutare separată
pentru componentId și spawnId. Notificările generale precum RESTORE_HMI rămân
la SDK. SDK-ul BMW nu este modificat, copiat sau inclus în pachet.

Pictogramele de selecție păstrează ResourceId-ul stabil; helperul actualizează
numai propriul fișier PNG al furnizorului. Imaginea widgetului plasat se desenează
separat și poate afișa pictograma originală. Cache-ul de pictograme la un update
al aplicației țintă rămâne de verificat fizic.

Starea afișează distinct aplicațiile pregătite, legătura cu widgeturile și
trimiterea definițiilor. O trimitere confirmată de API nu este declarată drept
confirmare vizuală a selectorului. Textele de stare folosesc StringId-uri native,
în limba iDrive, inclusiv când API-ul SDK pentru citirea limbii diferă.

După o actualizare de firmware, testul de lansare trebuie repetat pe mașină.
