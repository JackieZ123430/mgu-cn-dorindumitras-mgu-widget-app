MGU widget app 0.2.9 — test cu intrări separate în selectorul BMW

1. Dezarhivează MGU-widget-app-0.2.9-Test-Stick.zip pe laptop.
2. Copiază folderul mgu-repo în rădăcina stickului. Dacă există deja, copiază
   subfolderul mgu-home-test în mgu-repo existent.
3. Introdu stickul, deschide MGU Store și apasă Check now.
   Dacă ai o versiune anterioară, înlocuiește pe stick subfolderul mgu-repo/mgu-home-test, apoi
   actualizează întâi MGU widget app Service la 0.2.9 și după aceea MGU widget app la 0.2.9.
   Noua versiune urmărește lansările mai rapide, conținutul stabil pe Home
   și detectarea aplicațiilor nou instalate.
4. Instalează MGU widget app. MGU widget app Service este dependență inclusă. Verifică
   să fie instalate ambele la versiunea 0.2.9.
5. După actualizarea ambelor componente, deschide MGU widget app.
   În PuTTY poți verifica:

   systemctl is-active dorin-mgu-home.service

   Rezultatul așteptat este active. Dacă apare failed sau inactive, trimite
   rezultatul și mesajul Store.
   Deschide MGU widget app o dată. Apasă Actualizează lista și așteaptă până la
   30 secunde. Ecranul arată câte aplicații sunt pregătite și starea legăturii cu BMW.
   Așteaptă mesajul «Definiții trimise către BMW. Verifică selectorul de widgeturi.»
   Dacă afișează o eroare sau așteptare continuă, trimite fotografia stării.
   Aici nu se alege o aplicație comună pentru widgeturi.
6. Revino în Home BMW. Deschide selectorul original al conținutului unui widget.
   Caută aplicații fără widget propriu, de exemplu Warmup și G Force, dacă sunt
   instalate. Ele trebuie să apară ca intrări separate, cu numele și pictograma
   lor. Ambient Drive rămâne prin widgetul său existent.
7. Alege Seats pentru un widget, apoi RideTube pentru un al doilea widget.
   Apasă-le pe rând: fiecare trebuie să deschidă aplicația sa. Întoarce-te la
   Home după fiecare apăsare și verifică să nu se fi schimbat celălalt widget.
   Verifică mai întâi o pornire la rece, apoi repetă apăsarea după revenire
   la Home. Încearcă pe loc, cu iDrive pornit.
8. Verifică și dimensiunea mică/mare, precum și două plasări ale aceleiași aplicații.
9. Verifică și că o aplicație nou instalată apare în selector fără update la
   MGU widget app. Redeschide selectorul după o sincronizare a catalogului.
10. Lasă mașina să intre în sleep. După revenire, verifică ambele asocieri și
   deschiderea. Testul păstrării la un update al aplicației țintă se face când
   există un update potrivit; nu trebuie reinstalat MGU widget app pentru acel update.

Pentru acest update nu este necesară altă citire înainte de instalare.

Trimite o fotografie a selectorului și a celor două widgeturi, plus rezultatul
apăsării fiecăruia. Verifică dacă apar intrări goale sau multe intrări MGU widget app:
acestea nu trebuie să apară. Sloturile nealocate nu primesc celulele
obligatorii care publică o intrare în selector.

Dacă lista nu apare, redeschide MGU widget app, apasă Actualizează lista și trimite
fotografia stării afișate. Nu reinstala alte aplicații și nu modifica MainApp.

Pentru diagnoză prin PuTTY, rulează fiecare comandă o singură dată:

journalctl -u dorin-mgu-home.service -b -n 60 --no-pager -o cat

node /var/opt/dorin-mgu-home/current/client.js status

Dacă aplicația sau widgetul nu se deschide, trimite și jurnalul propriu MGU widget app
prin WinSCP: în directorul data al aplicației, fișierul dorin_mguhome.log.
Nu trimite cheia SSH sau parole.

Limite: prototip pentru MainApp citit de pe mașina ta; maximum 64 de asocieri
rezervate, aplicații Store cu o singură intrare publică. Aplicațiile dezinstalate
își păstrează ID-ul rezervat și apar indisponibile, fără redirecționare.
Widgeturile generice oferă nume, pictogramă și deschidere, fără date live din
aplicația țintă. Pachetul permite testarea offline din aceeași versiune publicată pe GitHub.
