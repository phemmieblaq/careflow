const stages=[
['01 / Healthcare assistant','Draft · Assigned to the incoming nurse','Send handover','In CareFlow the sender chooses a recipient. The API checks ward access before storing a handover.'],
['02 / Incoming nurse','Unread · One handover addressed to you','Review handover','The nurse can find the note in the handover queue. The load test checks that only the intended staff can access it.'],
['03 / Healthcare assistant','Reviewed · Receipt confirmed','Restart walkthrough','Review records that the nurse has seen the note. The patient’s request still needs follow-up. The benchmark checks submitted and reviewed counts against the database.']]
let step=0
function renderTour(){
  const row=stages[step]
  ;['role','progress','advance','explain'].forEach((id,i)=>document.getElementById(id).textContent=row[i])
}
document.getElementById('advance').onclick=()=>{step=(step+1)%stages.length;renderTour()}
renderTour()
