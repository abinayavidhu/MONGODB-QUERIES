const invoke = require("../../lib/http/invoke");
let _ = require('lodash');
var moment = require('moment');
const parseJson = require('parse-json');

// 2. To calculate the each monday to add 7 days , it should less than batch end date
function getAllWeeks(startDate, stopDate) {
    var dateArray = [];
    var currentDate = moment(startDate);
    var endDate = moment(stopDate);
    while (currentDate <= endDate) {
        let startDayNew = moment(currentDate).format('dddd');
        // if (startDayNew=='Monday'){
            dateArray.push(moment(currentDate).format('YYYY-MM-DD'))
        // }
        currentDate = moment(currentDate).add(7, 'days');
    }
    return dateArray;
}
//end

let VILTGradingReport = async(params)=> {
    try{
        var batchdata = {
            database: 'course',
            model: 'batch_details',
            docType: 1,
            query: [
                {$match : {batchid:params.batchid}},
                { $unwind: "$user_details" },
                { $group: { "_id": "$user_details.id" } },
                { $group: { _id: "", userIds: { $push: "$_id" } } },
                { $project: { userIds: 1 , _id:0} }
            ]
        }
        let responseDatanew = await invoke.makeHttpCall("post", "aggregateData", batchdata);
        if (responseDatanew && responseDatanew.data && responseDatanew.data.length){  
            let userIds = [];
            if (params.userid){
                userIds = [params.userid]
            } else{
                userIds = responseDatanew.data[0].userIds
            }
            var postdata = {
                database: 'course',
                model: 'activity_details',
                docType: 1,
                query: [
                    { $match: {"batchid" : params.batchid}},
                    { $unwind: "$moduledetails"},
                    { $unwind: "$moduledetails.topicdetails" },
                    { $match: { "moduledetails.topicdetails.activitytype": "Live Classroom" } },
                    { $unwind: { path: "$moduledetails.topicdetails.attendencedetails" }},
                    {$addFields : {"userid" : userIds}},
                    { $match: {"moduledetails.topicdetails.attendencedetails.UserId" : {$in :  userIds}}},
                    {$addFields :
                        {"startdate": { 
                            "$toDate":  "$moduledetails.topicdetails.startdate",
                        } }
                    },
                    {$addFields :
                        {"enddate": { 
                            "$toDate":  "$moduledetails.topicdetails.enddate",
                        } }
                    },
                    {$addFields : {
                        "VILTduration": { $round: {
                                $divide: [{ $subtract: ["$enddate", "$startdate"] }, 1 * 60 * 1000]
                            }},
                        }
                    
                    },
                    {$addFields :
                    {"VILTattendance": {
                        "$cond": {
                                "if":  { $and : [{ $in: ["$moduledetails.topicdetails.attendencedetails.UserId","$userid"] },
                                { $in: ["$moduledetails.topicdetails.attendencedetails.Attendence",["Yes","yes"]] }]},
                                "then": { $round: {
                                            $divide: [{ $subtract: ["$enddate", "$startdate"] }, 1 * 60 * 1000]
                                        }},
                                "else": 0
                            }          
                    }
                    }
                    },
                    {$addFields :
                        {"VILTlearner": {
                            "$cond": {
                                    "if":  { $and : [{ $in: ["$moduledetails.topicdetails.attendencedetails.UserId","$userid"] },
                                    { $in: ["$moduledetails.topicdetails.attendencedetails.Attendence",["Yes","yes"]] }]},
                                    "then": 1,
                                    "else": 0
                                }          
                        }
                        }
                    },
                    {$group:{_id:{"userid":"$moduledetails.topicdetails.attendencedetails.UserId","useremail":"$useremail","batchid":"$batchid","courseid":"$courseid","modulename":"$moduledetails.topicdetails.modulename"
                    },
                    "VILTsessionCount":{$sum:1},
                    "VILTdurationCount":{$sum:"$VILTduration"},
                    "VILTattendanceCount":{$sum:"$VILTattendance"},
                    "VILTlearnerCount" : {$sum:"$VILTlearner"}
                    }} 
                ]

            }
            if (params.batchid && params.courseid){
                postdata.query[0].$match = {batchid:params.batchid, courseid: params.courseid}
            }
            let responseData = await invoke.makeHttpCall("post", "aggregateData", postdata);
            if (responseData && responseData.data && responseData.data.length){               
                let VILTData=[];
                let VILTScore=0;
                let sumAttendence=0;
                let sumDuration=0;
                let FilteredCourse;
                let FilteredCourseIndex;
                for (const loopData of responseData.data) {
                    // check for old record , if exists update VILT releated data
                    let courseid = loopData._id.courseid
                    let batchid = loopData._id.batchid
                    let userid = loopData._id.userid
                    let modulename = loopData._id.modulename
                    //
                    if(VILTData && VILTData.length>0){
                        FilteredCourse = VILTData.filter(x => x.courseid === courseid && x.batchid === batchid && x.modulename === modulename && x.userid === userid);
                        FilteredCourseIndex = VILTData.findIndex(x => x.courseid === courseid && x.batchid === batchid && x.modulename === modulename && x.userid === userid);
                    }else{
                        FilteredCourse = undefined
                    }
                    if(FilteredCourse!=undefined && FilteredCourse.length>0){
                        sumDuration+= loopData.VILTdurationCount
                        sumAttendence+=loopData.VILTattendanceCount
                        VILTScore =  (sumAttendence/ sumDuration).toFixed(2)
                        VILTData[FilteredCourseIndex].moduledetails.push({
                            VILT: {VILTsessionCount: loopData.VILTsessionCount,
                            VILTdurationCount:loopData.VILTdurationCount,
                            VILTlearnerCount:loopData.VILTlearnerCount,
                            VILTattendanceCount:loopData.VILTattendanceCount,VILTscore:parseFloat(VILTScore)}
                        })
                    }else{
                        VILTScore =  ((loopData.VILTattendanceCount/ loopData.VILTdurationCount)*100).toFixed(2)
                        VILTData.push({ userid : loopData._id.userid, useremail : loopData._id.useremail,batchid: loopData._id.batchid,courseid: loopData._id.courseid,
                            moduledetails: [{modulename : loopData._id.modulename, VILT: {VILTsessionCount: loopData.VILTsessionCount,
                                VILTdurationCount:loopData.VILTdurationCount,
                                VILTlearnerCount:loopData.VILTlearnerCount,
                                VILTattendanceCount:loopData.VILTattendanceCount,VILTscore:parseFloat(VILTScore)}}]
                        })
                    }
                }
                if (VILTData){
                    for (const viltelement of VILTData) {
                        var readReportdata = {
                            database: 'user',
                            model: 'grading_report',
                            docType: 1,
                            query: {batchid:viltelement.batchid, courseid: viltelement.courseid, userid: viltelement.userid}
                        };
                        let reportData = await invoke.makeHttpCall("post", "readData", readReportdata);
                        if (reportData && reportData.data && reportData.data.length){
                            // update VILT session data for each module
                            for (const moduleelement of viltelement.moduledetails) {
                                let findmoduleIndex = _.findIndex(reportData.data[0].moduledetails,{modulename :moduleelement.modulename})
                                if (findmoduleIndex!=-1){
                                    let findmodule = _.find(reportData.data[0].moduledetails,{modulename :moduleelement.modulename})
                                    if (findmodule){
                                        reportData.data[0].moduledetails[findmoduleIndex].VILT = moduleelement.VILT
                                }
                            }
                            }
                            //Update Old VILT
                            let UpdateVILTdata = {
                                database: 'user',
                                model: 'grading_report',
                                docType: 0,
                                query: reportData.data[0]
                            };
                            await invoke.makeHttpCall("post", "insert", UpdateVILTdata);
                            //
                        }
                        
                    }// forloop end
                    return { success : true, message : "VILT Score Updated Successfully!"}
                }
            }else{
                return { success : false, message : "No data!"}
            }
        }else{
            return { success : false, message : "No data!"}
        }
    }catch(error){
        return { success: false, message: error }
    }
}

let projectActivityGradingReport = async(params)=> {
    try{
        var postdata = {
            database: 'course',
            model: 'activity_details',
            docType: 1,
            query:[
                { $match: {"batchid" : params.batchid}},
                { $unwind: "$moduledetails"},
                { $unwind: "$moduledetails.topicdetails" },
                { $match: { "moduledetails.topicdetails.activitytype": "Project" } },
                { $unwind: "$moduledetails.topicdetails.learners"},
                {$group:{_id:{"userid":"$moduledetails.topicdetails.learners.id","useremail":"$moduledetails.topicdetails.learners.email",
                    "batchid":"$batchid","courseid":"$courseid","modulename":"$moduledetails.topicdetails.modulename",
                    "activityid":"$moduledetails.topicdetails.activityid"
                }}}
            ]
        }
        if (params.batchid && params.courseid){
            postdata.query[0].$match = {batchid:params.batchid, courseid: params.courseid}           
        }
        if (params.userid){         
            postdata.query.splice(5, 0, {$match : {"moduledetails.topicdetails.learners.id" : params.userid}})
        }
        let projectData = await invoke.makeHttpCall("post", "aggregateData", postdata);
        if (projectData && projectData.data && projectData.data.length){     
            // froumla_grading_report
            let readDataformula = {
                database: 'user',
                model: 'formula_grading_report',
                docType: 1,
                query : {is_active : true}
            };
            let formulaData = await invoke.makeHttpCall("post", "readData", readDataformula);
            if (formulaData && formulaData.data && formulaData.data.length != 0) {
                let scoreconfig2 = formulaData.data[0].assessment_setting.scoreconfig2
                for (const loopData of projectData.data) {
                    // check for old record , if exists update VILT releated data
                    let courseid = loopData._id.courseid
                    let batchid = loopData._id.batchid
                    let userid = loopData._id.userid
                    let modulename = loopData._id.modulename
                    //
                    var postdatauser = {
                        database: 'user',
                        model: 'user_uploaded_doc',
                        docType: 1,
                        query:[
                            { $match: {user_id: userid}},
                            { $unwind : "$projectActivity"},
                            { $match: {"projectActivity.batchid" : batchid,"projectActivity.activityId" : loopData._id.activityid,"projectActivity.grade_status":"Evaluated"
                            }},
                            {$project : {"projectActivity.total_mark" :1 , "projectActivity.score_mark" :1}}
                        ]
                    }
                    let userData = await invoke.makeHttpCall("post", "aggregateData", postdatauser);
                    if (userData && userData.data && userData.data.length){
                        let score_mark = userData.data[0].projectActivity.score_mark
                        let total_mark = userData.data[0].projectActivity.total_mark
                        let hundredpercentScore = (parseFloat(score_mark) / total_mark)*100
                        hundredpercentScore = hundredpercentScore * (scoreconfig2/100)
                        hundredpercentScore = hundredpercentScore.toFixed(2)
                        var readReportdata = {
                            database: 'user',
                            model: 'grading_report',
                            docType: 1,
                            query: {batchid:batchid, courseid: courseid, userid: userid}
                        };
                        let reportData = await invoke.makeHttpCall("post", "readData", readReportdata);
                        if (reportData && reportData.data && reportData.data.length){
                            // update Project Activity score data by module 
                                let findmoduleIndex = _.findIndex(reportData.data[0].moduledetails,{modulename : modulename})
                                if (findmoduleIndex!=-1){
                                    let findmodule = _.find(reportData.data[0].moduledetails,{modulename :modulename})
                                    if (findmodule){
                                        reportData.data[0].moduledetails[findmoduleIndex].assessmentscore.scorefield2 = hundredpercentScore
                                }
                            }
                            //Update Old VILT
                            let Updateprojectdata = {
                                database: 'user',
                                model: 'grading_report',
                                docType: 0,
                                query: reportData.data[0]
                            };
                            await invoke.makeHttpCall("post", "insert", Updateprojectdata);
                        }
                    }
                }//forloop end
                return { success : true, message : "Project Score Updated Successfully!"}
            }else{
                return { success: false, message: 'No Data!' }
            }
        }
    }catch(error){
        return { success: false, message: error }
    }
}

let downloadAssessmentReport = async(params)=>{
    try{
        // let Password = Math.floor(1000000 + Math.random() * 9000000);
        var Password = Math.random().toString(36).slice(-6);
        var readbatchData = {
            database: 'course',
            model: 'batch_details',
            docType: 1,
            query: [               
                {$match : {"batchid":params.batchid}},
                {$unwind : "$course_details"},
                {$match : {"course_details.id":params.courseid}},
                {$unwind : "$user_details"},
                {$addFields : {"userid" : "$user_details.id","lastname" : "","username" : "$user_details.name","label" : "$user_details.name",
                    "useremail" : "$user_details.email","mail" : "$user_details.email","coursename":"$course_details.name","courseid":"$course_details.id",
                    "interface":"English", "type": params.type,"password": Password}},
                {$project : {"userid":1,"username":1 ,"useremail":1,"mail":1,
                    "batchname":1, "batchid" : 1 , "coursename" : 1,"courseid" : 1,
                    "interface":1, "type": 1,"password": 1,"lastname":1,"label":1,
                    "deliveryname": { $concat: [ "$batchname", " - ", "$coursename" , "-", "$type" ]}
                }}
                ]
        }         
        let reportData = await invoke.makeHttpCall("post", "aggregateData", readbatchData);
        if (reportData && reportData.data && reportData.data.length>0){
        let scoreData = await learnerScore(params)
           reportData.data.forEach(element =>{
            if(scoreData.length > 0){
                scoreData.forEach(item =>{
                    if(element.userid === item.userId && element.courseid === item.courseid && element.type === item.assessment_type){
                        element.totalmarks =  item.totalmarks ,
                        element.marksobtained = item.marksobtained  
                        element.attendanceStatus = item.attendanceStatus  
                    }
                })
            }
            })
              return reportData.data
        }else{
            return false
        }
    }catch(error){
        return { success: false, message: error }
    }
}
let learnerScore  = async(params) =>{ 
    try{
        var existingScore ={
            database: 'user',
            model: 'assessment_info',
            docType: 1,
            query: [
                {$match:{"batch_details.batch_id" : params.batchid,"assessment_type" :params.type}},
                {$unwind:"$users"},
                {$group:{
                    "_id": {
                       // "report_id": "$report_id",
                        "batch_id": "$batch_details.batch_id"
                    },
                    "batchDetails": {
                        $push: {
                            "userId": "$users.userid",
                            "courseid": "$users.courseid",
                            "course_name": "$course_details.course_name",
                            "totalmarks": "$users.totalmarks",
                            "marksobtained": "$users.marksobtained",
                            "assessment_type": "$users.assessment_type",
                            "attendanceStatus": "$users.attendanceStatus"
                        }}
                    }}
                ]
        } 
    let reportData = await invoke.makeHttpCall("post", "aggregateData", existingScore);
    if (reportData && reportData.data && reportData.data.length>0){
        return reportData.data[0].batchDetails
    }else{
        return false
    }
}catch(error){
    return { success: false, message: error }
  }
}   
let getGradingSelfLearningReport = async (params) => {
    try {
        let matchjson={};
       if (params.userid && params.batchid) {
            matchjson = { "batchid": params.batchid , "user_id": params.userid,"course_id" : params.courseid}
        } else {
            matchjson = { "batchid": params.batchid,"course_id" : params.courseid }
        }
       let matchData = {
            database: 'user',
            model: 'player_module_dtl',
            docType: 1,
            query:[
                { $match: matchjson},
                { $unwind: { path: "$module" } },
                {
                    $lookup: {
                        from: "users_v2",
                        localField: "user_id",
                        foreignField: "user_id",
                        as: "emailDetails"
                    }
                },
                {$unwind: "$emailDetails" },
                {$lookup: {
                    from: "player_topic_dtl",
                    let: { batchid: "$batchid",moduleid:"$module.id",userid:"$user_id",courseid:"$course_id" },
                    pipeline: [
                        { $match: { $and: [{ $expr: { $eq: ["$user_id", "$$userid"] } },{ $expr: { $eq: ["$course_id", "$$courseid"] } }, { "$expr": { "$eq": ["$batchid", "$$batchid"] } },
                        { "$expr": { "$eq": ["$module_id", "$$moduleid"] } }] } },
                        {$addFields: {
                            topic_name: "$topic.topic_name",
                            link:"$topic.link",
                            topicstatus:"$topic.topicstatus",
                            id:"$topic.id",
                            status:"$topic.status",
                            start_timestamp:"$topic.start_timestamp",
                            session_time:"$topic.session_time",
                            end_timestamp:"$topic.end_timestamp",
                            estimated_time:"$topic.estimated_time"   
                        }}
                    ],
                    as: "topic_dtl"}}, 
                {$group:{
                    _id:{    
                    "Username" : "$emailDetails.full_name",
                    "Userid" : "$emailDetails.user_id",
                    "Emailid" : "$emailDetails.emailObject.email",
                    "Course_id"   : "$course_id", 
                    "course_name" : "$course_name"},
                    module:{$addToSet:{
                                id : "$module.id",
                                modulestatus : "$module.modulestatus",
                                module_name : "$module.module_name",
                                week : "$module.week",
                                topic : "$topic_dtl"
                        }}   
                    }},
                {$project:{
                    _id:0,
                    Username:"$_id.Username",
                    Userid:"$_id.Userid",
                    Emailid:"$_id.Emailid",
                    Course_id:"$_id.Course_id",
                    course_name:"$_id.course_name",
                    module:1
                }}
                ]
        }      
        // if (params.courseid){         
        //     matchData.query.splice(2, 0, {$match : {"course_id" : params.courseid}})
        // }
        let matchResponse = await invoke.makeHttpCall("post", "aggregateData", matchData);  
        let responsedata  = matchResponse.data      
        let responseArray=[]  
        let readDataformula = {
            database: 'user',
            model: 'formula_grading_report',
            docType: 1,
            query : {is_active : true}
        };
        let formulaData = await invoke.makeHttpCall("post", "readData", readDataformula);          
        let multifactorpoint = formulaData.data[0].score_setting.multiplicationfactor
        // acutal topic duration -> fetch from WCA, module details
        let readDataWCA = {
            database: 'wca',
            model: 'module_details',
            docType: 1,
            query : {courseid : params.courseid}
        };
        let wcaCourseData = await invoke.makeHttpCall("post", "readData", readDataWCA);   
        //////////////////////
        for (let element of responsedata){   
            element.module.map(ele => {
                let topicLoop = [] 
                let i = 0
                let j = 0
                let k = 0
                // let totalduration = [];
                // let actualdurationWCA = [];
                let totalTopic = 0;
                ////////////acutal topic duration -> fetch from WCA, module details/////////////
                let wcaModuleData = _.filter(wcaCourseData.data[0].coursedetails, {modulename : ele.module_name})
                ////////////////////////
                let actual_topic_mins=0,module_completed_topic_mins=0,module_actual_topic_mins=0;
                ele.topic.map(async item => {
                    totalTopic++
                    var timecont = moment.duration(item.session_time).asHours()
                    // totalduration.push(timecont) 
                    ////////////acutal topic duration -> fetch from WCA, module details/////////////
                    
                    let wcaTopicData = _.filter(wcaModuleData[0].moduledetails, {topicname : item.topic_name})
                    wcaTopicData.map(wcaItem=>{
                        var wcaTimecount = moment.duration(wcaItem.estimated_time).asHours()
                        // actualdurationWCA.push(wcaTimecount)  
                        actual_topic_mins = wcaTimecount
                    })
                    ///////////////////////////////////////////////////////////////////////
                    let is_completed_topic = 0
                    if (item.status === "Passed" || item.status === "completed") {
                        i++
                        is_completed_topic = 1
                    }
                    if (item.status === undefined) {
                        j++
                    }
                    if (item.status === "process" || item.status === "incomplete") {
                        k++
                    }
                    // let completed_topic_mins = await convertTomins(timecont)
                    var decimalTime1 = parseFloat(timecont);
                    decimalTime1 = decimalTime1 * 60 * 60;
                    var hours1 = Math.floor((decimalTime1 / (60 * 60)));
                    decimalTime1 = decimalTime1 - (hours1 * 60 * 60);
                    var minutes1 = Math.floor((decimalTime1 / 60));
                    decimalTime1 = decimalTime1 - (minutes1 * 60);
                    var seconds1 = parseInt(decimalTime1 % 60, 10);
                    if (hours1 < 10) {
                        hours1 = "0" + hours1;
                    }
                    if (minutes1 < 10) {
                        minutes1 = "0" + minutes1;
                    }
                    if (seconds1 < 10) {
                        seconds1 = "0" + seconds1;
                    }
                    var moduleduration1 = "" + hours1 + ":" + minutes1 + ":" + seconds1;          
                    var topicDuration1 = moment.duration(moduleduration1).asMinutes()
                    let roundOffduration1 = topicDuration1.toFixed(0)
                    ///////////////////////
                    // let completed_topic_mins = await convertTomins(timecont)
                    var decimalTime_A = parseFloat(actual_topic_mins);
                    decimalTime_A = decimalTime_A * 60 * 60;
                    var hours_A = Math.floor((decimalTime_A / (60 * 60)));
                    decimalTime_A = decimalTime_A - (hours_A * 60 * 60);
                    var minutes_A = Math.floor((decimalTime_A / 60));
                    decimalTime_A = decimalTime_A - (minutes1 * 60);
                    var seconds_A = parseInt(decimalTime_A % 60, 10);
                    if (hours_A < 10) {
                        hours_A = "0" + hours_A;
                    }
                    if (minutes_A < 10) {
                        minutes_A = "0" + minutes_A;
                    }
                    if (seconds_A < 10) {
                        seconds_A = "0" + seconds_A;
                    }
                    var moduleduration_A = "" + hours_A + ":" + minutes_A + ":" + seconds_A;          
                    var topicDuration_A = moment.duration(moduleduration_A).asMinutes()
                    let roundOffduration_A = topicDuration_A.toFixed(0)
                    ///////////////////////
                    module_actual_topic_mins+=  parseInt(roundOffduration_A)
                    module_completed_topic_mins+=  parseInt(roundOffduration1)
                    topicLoop.push({
                        is_completed_topic : is_completed_topic,
                        completed_topic_mins : parseInt(roundOffduration1),
                        actual_topic_mins : parseInt(roundOffduration_A)
                    })
                });
                var pendingweekcount = j + k
                responseArray.push({
                        batchid: params.batchid,
                        Username: element.Username,
                        userid: element.Userid,
                        emailid: element.Emailid,
                        courseid: element.Course_id,
                        moduledetails: [{
                            modulename: ele.module_name,
                            selflearning: {
                                no_of_topic: totalTopic,
                                // actualtopicduration: durationmins,
                                actualtopicduration: module_actual_topic_mins,
                                completedtopicduration: module_completed_topic_mins,
                                pendingfortheweek: pendingweekcount,
                                Completedfortheweek: i,
                                selflearningscore: 0,
                                selflearningpercentage : 0,
                                topicLevelData : topicLoop
                            }
                        }]
                })
                //                                                          
        }) 
        }
        if (responseArray) {
            for (const grading of responseArray) {
                var readReportdata1 = {
                    database: 'user',
                    model: 'grading_report',
                    docType: 1,
                    query: { batchid: grading.batchid, courseid: grading.courseid, userid: grading.userid }
                    // query : {batchid : "546229622197445"}
                };
                let reportData = await invoke.makeHttpCall("post", "readData", readReportdata1);
                if (reportData && reportData.data && reportData.data.length) {
                    for (const moduleelement of grading.moduledetails) {
                        let findmoduleIndex = _.findIndex(reportData.data[0].moduledetails, { modulename: moduleelement.modulename })
                        if (findmoduleIndex != -1) {
                            let findmodule = _.find(reportData.data[0].moduledetails, { modulename: moduleelement.modulename })
                            if (findmodule) {
                              reportData.data[0].moduledetails[findmoduleIndex].selflearning = moduleelement.selflearning
                            }
                        }
                    }
                    let Updateselflearningdata = {
                        database: 'user',
                        model: 'grading_report',
                        docType: 0,
                        query: reportData.data[0]
                    };
                    await invoke.makeHttpCall("post", "insert", Updateselflearningdata);                   
                }
            }
            return { success: true, message: responseArray };
        }
        else {
            return { success: false, message: "There is no more record." };
        }
    } catch (error) {
        if (error && error.code == 'ECONNREFUSED') {
            return { success: false, message: 'Dataservice not running' }
        } else {
            return { success: false, message: error }
        }
    }
}
  let batchcheck = async (params) => {
    try {
        let matchjson={};
        if (params.courseid && params.userid && params.batchid) {
            matchjson = { "batchid": params.batchid , "courseid": params.courseid , "userid": params.userid}
        } else if (params.courseid && params.batchid) {
            matchjson = { "batchid": params.batchid , "courseid": params.courseid }
        } else {
            matchjson = { "batchid": params.batchid }
        }
        var readReportdata1 = {
            database: 'user',
            model: 'grading_report',
            docType: 1,
            query: matchjson
        };
        let queryresult = await invoke.makeHttpCall("post", "readData", readReportdata1);       
        return { success: true, message: queryresult.data};
      } catch (error) {
        if(error&&error.code=='ECONNREFUSED'){
            return {success:false,message:'Dataservice not running'}
        }else{
            return {success:false,message:error}
        }      
    }
  }
  let getBatchDetails = async (params) => {
    try { 
        let matchData = {
            database: 'course',
            model: 'batch_details',
            docType: 1,
            query: [
                {
                    $match: {

                        "batchid": params.batchid,
                    }
                },
                { $unwind: "$user_details" },
                { $unwind: "$course_details" },
                {
                    $project:
                    {
                        "courseid": "$course_details.id",
                        "userid": "$user_details.id",
                        "email": "$user_details.email",
                        "batchname": "$batchname",
                        "batchstartdate": "$batchstartdate",
                        "batchenddate": "$batchenddate"
                    }
                }
            ]
        }      
        //if addNew Course to the batch, it should reflect into grading report
        if (params.courseid){         
            matchData.query.splice(3, 0, {$match : {"course_details.id" : params.courseid}})
        }
        //end
        // if addNew USER to the batch, it should reflect into grading report
        if (params.userid){         
            matchData.query.splice(4, 0, {$match : {"user_details.id" : params.userid}})
        }
        //end
        let matchResponse = await invoke.makeHttpCall("post", "aggregateData", matchData);  
        let responsedata  = matchResponse.data
        let courseid = [...new Set(responsedata.map(item => item.courseid))];
        let batcharray=[]
        if (responsedata.length>0){ 
            for (const grading of courseid) {
                let readReportdata1 = {
                    database: 'wca',
                    model: 'module_details',
                    docType: 1,
                    query: { courseid: grading }
                };
                let reportData = await invoke.makeHttpCall("post", "readData", readReportdata1);
                reportData.data.forEach(element => {
                    element.coursedetails.map(item => {
                        batcharray.push({
                            courseid: grading,
                            TotalTopic: item.moduledetails.length,
                            modulename: item.modulename,
                            week : item.week
                        })
                    })
                })
            }        
            let finalresult = responsedata.map(item => {
                let finobj = {}
                let moduledetails = []
                finobj.batchid = params.batchid
                finobj.batchname = item.batchname
                finobj.batchstartdate = item.batchstartdate
                finobj.batchenddate = item.batchenddate
                finobj.userid = item.userid
                finobj.courseid = item.courseid
                var i = 1
                batcharray.forEach(element => {
                    if (element.courseid !== undefined && item.courseid === element.courseid) {
                        moduledetails.push({
                            no_of_module: element.TotalTopic,
                            modulestatus: "",
                            modulename: element.modulename,
                            week: element.week,
                            selflearning: {
                                no_of_topic: 0,
                                actualtopicduration: 0,
                                completedtopicduration: 0,
                                pendingfortheweek: 0,
                                Completedfortheweek: 0,
                                selflearningscore: 0,
                                topicLevelData:[],
                                week : "",
                                weekStatus: "",
                                updatedDocument : false
                            },
                            LPScore: 0,
                            assessmentscore: {
                                scorefield1: 0,
                                scorefield2: 0,
                                scorefield3: 0,
                                scorefield4: 0
                            },
                            // queryQuestion : {
                            //     total_no_of_question : element.total_no_of_question || 0,
                            //     question_score : 0,
                            //     question_percentage : 0,
                            //     week : "",
                            //     weekStatus: "",
                            //     updatedDocument : false
                            // },
                        })
                    }
                })
                finobj.moduledetails = moduledetails
                finobj.finalscore = {
                    grade: 0,
                    gradepoint: 0,
                    rawscore: 0
                }
                finobj.GPscore = 0
                return finobj;
            })
        
            if(finalresult.length>0)
                {  
                let InsertBatchdata = {
                    database: 'user',
                    model: 'grading_report',
                    docType: 0,
                    query: finalresult
                };
                await invoke.makeHttpCall("post", "insertMany", InsertBatchdata); 
                
                return { success: true, message:finalresult};   
                }
                else
                {
                    return { success: true, message:"No Data"}; 
                }      
            }
            else {
                return { success: false,message:"There is no more record." };
            }
    } catch (error) {
        if(error&&error.code=='ECONNREFUSED'){
            return {success:false,message:'Dataservice not running'}
        }else{
            return {success:false,message:error}
        }      
    }
  }
  let UpdateAssessmentReport = async (params) => {
    try {
        let matchjson={};
        if (params.courseid && params.userid && params.batchid) {
            matchjson = { "users.batchid": params.batchid , "users.courseid": params.courseid , "users.userid": params.userid}
        }else if (params.courseid && params.batchid) {
            matchjson = { "users.batchid": params.batchid , "users.courseid": params.courseid}
        } else {
            matchjson = { "users.batchid": params.batchid }
        }
       let matchData = {
            database: 'user',
            model: 'assessment_info',
            docType: 1,
            query: [
              {
                $match: matchjson
             },              
             {$unwind: "$users" },
                {               
                    $project : 
                    {
                        "courseid" : "$users.courseid",
                        "userid" : "$users.userid",
                        "email" : "$users.email",
                        "totalmark" : "$users.totalmarks",
                        "totalscore"   : "$users.marksobtained",
                        "assessment_type" : "$users.assessment_type"                   
                   }                 
                }
            ]
        }      
        if (params.courseid && params.userid && params.batchid) {
            matchData.query.splice(2, 0, {$match : matchjson})
        }
        let matchResponse = await invoke.makeHttpCall("post", "aggregateData", matchData);  
        let responsedata  = matchResponse.data
        let readDataformula = {
            database: 'user',
            model: 'formula_grading_report',
            docType: 1,
            query : {is_active : true}
        };
        let formulaData = await invoke.makeHttpCall("post", "readData", readDataformula);          
        let scoreconfig1 = formulaData.data[0].assessment_setting.scoreconfig1 
        let scoreconfig2 = formulaData.data[0].assessment_setting.scoreconfig2
        let scoreconfig3 = formulaData.data[0].assessment_setting.scoreconfig3
        let scoreconfig4 = formulaData.data[0].assessment_setting.scoreconfig4   
        let report = []
        var scorefield1 = 0
        var scoretest1 = 0
        var scoretest2 = 0
        var scorefield2 = 0
        var scoretest3 = 0
        var scorefield3 = 0   
        responsedata.forEach(element =>{      
            const test1 = _.find(responsedata, item => { return item.assessment_type === 'Test1' && item.userid === element.userid &&  item.courseid === element.courseid}); 
            if (test1){
                scoretest1=(test1.totalscore/test1.totalmark)*100;
                scorefield1=Math.round(scoretest1*(scoreconfig1/100)) 
            }else{
                scorefield1 = 0
            }
            const test2 = _.find(responsedata, item => { return item.assessment_type === 'Test2' && item.userid === element.userid &&  item.courseid === element.courseid });
            if(test2){
                scoretest2=(test2.totalscore/test2.totalmark)*100;
                scorefield2=Math.round(scoretest2*(scoreconfig3/100))    
            }else{
                scorefield2 = 0
            }
            const test3 = _.find(responsedata, item => { return item.assessment_type === 'Test3' && item.userid === element.userid &&  item.courseid === element.courseid });
            if(test3){
                scoretest3=(test3.totalscore/test3.totalmark)*100;
                scorefield3=Math.round(scoretest3*(scoreconfig4/100)) 
            }else{
                scorefield3 = 0
            }
            report.push({
              courseid:element.courseid,
              userid :element.userid,
              batchid:params.batchid,
              moduledetails:[{
                assessmentscore : {
                    scorefield1 : scorefield1,                   
                    scorefield3 : scorefield2,
                    scorefield4 : scorefield3            
                }
              }]            
           })  
         })     
       if(responsedata.length>0)
        {          
        //    report.forEach(async(assesment) =>{   
            for (const assesment of report){
                var readReportdata2 = {
               database: 'user',
               model: 'grading_report',
               docType: 1,
               query: {batchid:assesment.batchid, courseid: assesment.courseid, userid: assesment.userid}               
           };
            let reportData = await invoke.makeHttpCall("post", "readData", readReportdata2);  
            if (reportData && reportData.data && reportData.data.length)
             {          
                for (const moduleelement of assesment.moduledetails) {               
                   if (reportData.data[0].moduledetails[0].assessmentscore){                                    
                       reportData.data[0].moduledetails[0].assessmentscore.scorefield1 = moduleelement.assessmentscore.scorefield1                     
                       reportData.data[0].moduledetails[0].assessmentscore.scorefield3 = moduleelement.assessmentscore.scorefield3
                       reportData.data[0].moduledetails[0].assessmentscore.scorefield4 = moduleelement.assessmentscore.scorefield4                     
                       break;
            }          
           }  
            let UpdateAssessmentdata = {
            database: 'user',
            model: 'grading_report',
            docType: 0,
            query: reportData.data[0]
             };
            await invoke.makeHttpCall("post", "insert", UpdateAssessmentdata);
            // return { success: true, message:"Record is successfully inserted!"};
            }
            else
            {
                return { success: true, message:"Record could not be inserted"};
            }           
        }
        // return { success: true, message:""};          
        }
    else{
        return { success: false,message:"There is no more record." };
    }       
    } catch (error) {
        if(error&&error.code=='ECONNREFUSED'){
            return {success:false,message:'Dataservice not running'}
        }else{
            return {success:false,message:error}
        }      
    }
  }


// check grade score between range 
function inRange(x, min, max) {
    x = Math.round(x)
    return ((parseInt(x)-min)*(parseInt(x)-max) <= 0);
}

// Dropdown API - to list all batch name
let getAllbatchData = async(data)=>{
    try{
        var readbatchData = {
            database: 'course',
            model: 'batch_details',
            docType: 1,
            query: [               
                {$match : data},
                {$sort : {_id : -1}},
                {$project : {"batchid":1,"batchname":1, "course_details":1}}
                ]
            }
        let reportData = await invoke.makeHttpCall("post", "aggregateData", readbatchData);
        if (reportData && reportData.data && reportData.data.length>0){
            return reportData.data
        }else{
            return false
        }
    }catch(err){
        return { success: false, message: err }
    }
}


let get_assessment_log_report = async (data) => {
    try {
        var limit_record = 10;
        var skip_record = parseInt(data.pagenumber) * parseInt(limit_record);
        var getquery = {
            database: 'user',
            model: 'assessment_report',
            docType: 1,
            query: [
                {"$match": {"is_active" : "true"}},
                {"$addFields": { created_on: { $add: ["$created_on", 5.50 * 60 * 60 * 1000] } } },
                { "$addFields": {"created_date": {"$dateToString": {"format": "%d-%m-%Y","date": "$created_on","timezone": "GMT"} }} },
                { "$addFields": {"created_hour": {"$dateToString": {"format": "%H","date": "$created_on","timezone": "GMT"}}} },
                { "$addFields": {"created_minute": { "$dateToString": { "format": "%M","date": "$created_on","timezone": "GMT"}}} },
                {"$addFields": {"created_on": {"$cond": {
                "if": { "$gt": [ { "$toInt" :"$created_hour" },12] },
                "then": { $concat: ["$created_date"," ", { $toString: { "$subtract": [ { "$toInt" :"$created_hour" }, 12 ] } },":" ,"$created_minute" , " pm" ]},
                "else": {
                "$cond": {
                "if": { "$eq": [{"$toInt" :"$created_hour"}, 12] },
                "then": { $concat: ["$created_date"," ","$created_hour",":" ,"$created_minute" , " pm" ]},
                "else": { $concat: [ "$created_date"," ","$created_hour", ":" ,"$created_minute" ," am" ] }
                }} }} }},
                {$project:{_id:1,report_id:1,batch_name:"$batch_details.batch_name",course_name:"$course_details.course_name",
                assessment_type:1,status:1,created_on:1,report_url:1}},
                {$facet: {
                        "count": [{ "$group": { _id: null, count: { $sum: 1 } } }],
                        "data": [{$sort:{_id:-1}},{ "$skip": skip_record }, { "$limit": limit_record }]
                    }}]
        };
        //role based implementation
        let roletype = data.roletype.split(" ")
        let matchjSON=undefined;
        let batchIds = [];
        if (data.instructorid!="undefined" && roletype[0]!='super_admin') {
            matchjSON = {"instructur_details.userid": data.instructorid}
        }else if(roletype[0]=='super_admin'){
            matchjSON = {"batchid":{$exists : true}}
        }
        if (matchjSON!=undefined){
            var batchdata = {
                database: 'course',
                model: 'batch_details',
                docType: 1,
                query: [
                    {$match : matchjSON},
                    {$sort : {_id : -1}},
                    { $group: { "_id": "$batchid" } },
                    { $group: { _id: "", batchIds: { $push: "$_id" } } },
                    { $project: { batchIds: 1 , _id:0} }
                ]
            }
            let responseDatanew = await invoke.makeHttpCall("post", "aggregateData", batchdata);
            if (responseDatanew && responseDatanew.data && responseDatanew.data.length>0){  
                batchIds=responseDatanew.data[0].batchIds
                if(batchIds){
                    getquery.query[0].$match = {"batch_details.batch_id":{$in : batchIds}};
                    // if (!_.isEmpty(data.search_string)) {
                    //     data.search_string = data.search_string.replace(/'/g, '"');
                    //     data.search_string = parseJson(data.search_string);
                    //     getquery.query.splice(6, 0, { "$match": { $and: data.search_string} });
                    // }
                     if (data.search_string!="undefined" && data.hasOwnProperty('search_string') && data.search_string != ""){
                        matchFilter = []
                        if(data.search_string.report_id!=undefined && data.search_string.report_id!=""){
                            matchFilter.push({'report_id': { $regex: data.search_string.report_id, $options: 'i'  }})
                        }if(data.search_string.batch_name!=undefined && data.search_string.batch_name!=""){
                            matchFilter.push({'batch_name': { $regex: data.search_string.batch_name, $options: 'i'  }})
                        }if(data.search_string.course_name!=undefined && data.search_string.course_name!=""){
                            matchFilter.push({'course_name': { $regex: data.search_string.course_name, $options: 'i'  }})
                        }if(data.search_string.assessment_type!=undefined && data.search_string.assessment_type!=""){
                            matchFilter.push({'assessment_type': { $regex: data.search_string.assessment_type, $options: 'i'  }})
                        }if(data.search_string.status!=undefined && data.search_string.status!=""){
                            matchFilter.push({'status': { $regex: data.search_string.status, $options: 'i'  }})
                        }
                        if(matchFilter.length){
                            getquery.query.splice(7, 0 , {$match : {$and: matchFilter}})
                        }
                    }
                    let redataas = await invoke.makeHttpCall("post", "aggregateData", getquery);
                    if(!_.isEmpty(redataas.data[0])){
                        if(redataas.data[0].count[0] && redataas.data[0].count.length>=1){
                            return {count:redataas.data[0].count[0].count,assessment_data:redataas.data[0].data};
                        }else{
                            return {count:0,assessment_data:[]};
                        } 
                    }else{
                        return {count:0,assessment_data:[]};
                    }  
                }else{
                    return {count:0,assessment_data:[]};
                } 

            }else{
                return {count:0,assessment_data:[]};
            }
        }else{
            return {count:0,assessment_data:[]};
        }
        //
          
    } catch (error) {
        return { status: error };
    }
};
let global_check = async (data) => {
    try {
        var replace_single_quotes = data.search_string.replace(/'/g, '"');
        var parse_search_content = parseJson(replace_single_quotes);
        return parse_search_content
    } catch (err) {
        return false;
    }
};


let makeAuditcall = async (data) => {
    try {
        let makeauditpost = await invoke.auditcall("post", "createaudit", data);
        var response = makeauditpost.data.result;
        return response
    } catch (err) {
        return { status: false };
    }
};
    const MinutestoHours = (value) => {       
    var decimalTime = value * 60;                    
    var hours = Math.floor((decimalTime / (60 * 60)));
    decimalTime = decimalTime - (hours * 60 * 60);
    var minutes = Math.floor((decimalTime / 60));
    decimalTime = decimalTime - (minutes * 60);
    var seconds = parseInt(decimalTime % 60, 10);  
    if(hours < 10)
        {
            hours = "0" + hours;
        }
        if(minutes < 10)
        {
            minutes = "0" + minutes;
        }
        if(seconds < 10)
        {
            seconds = "0" + seconds;
        }
       return  "" + hours + ":" + minutes + ":" + seconds;        
       }
let OverallGradingReport = async (params) => {
    try {
        let matchData = {
            database: 'user',
            model: 'grading_report',
            docType: 1,
            query: [
                {
                    $match:{ "batchid": params.batchid , "courseid": params.courseid}
                },
                {
                    $lookup: {
                        from: "users_v2",
                        localField: "userid",
                        foreignField: "user_id",
                        as: "emailDetails"
                    }
                },
                { $unwind: "$emailDetails" }]
        }
        let matchResponse = await invoke.makeHttpCall("post", "aggregateData", matchData);
        let responsedata = matchResponse.data
        let finalarray = []
        let assesment = [] 
        //      let readReportdata1 = {
        //     database: 'wca',
        //     model: 'module_details',
        //     docType: 1,
        //     query: {courseid: params.courseid}
        //   };
        //     let reportData = await invoke.makeHttpCall("post", "readData", readReportdata1); 
        //     var overalltopic = 0        
        //     for (const moduleinfo of reportData.data[0].coursedetails)
        //     {
        //         overalltopic+= moduleinfo.moduledetails.length  
        //     } 
            responsedata.forEach(element => {
            var selflearningcompleted = 0
            // var VILTcount = 0
            // var VILTsessioncount = 0
            // var numberofpost = 0
            // var VILTscore = 0
            // var collabarationscoreweek =0
            // var  VILTcompletedcount = 0 
            let TotalCompletedDuration = 0   
            let sumofprojectScore   = 0 
            let total_no_of_question = 0
            // let question_score = 0  
            let selflearningscore = 0 
            let ProjectMarksobtained = 0
            let ProjectTotalMarks = 0
            var overalltopic = 0 
            for (const moduleinfo of element.moduledetails) {
                sumofprojectScore += moduleinfo.assessmentscore.scorefield2
                TotalCompletedDuration += moduleinfo.selflearning.completedtopicduration
                selflearningcompleted += moduleinfo.selflearning.Completedfortheweek
                selflearningscore += moduleinfo.selflearning.selflearningscore
                overalltopic += moduleinfo.selflearning.no_of_topic
                if(typeof moduleinfo.assessmentscore.ProjectMarksobtained != 'undefined' &&  typeof moduleinfo.assessmentscore.ProjectTotalMarks != 'undefined'){
                ProjectMarksobtained = moduleinfo.assessmentscore.ProjectMarksobtained
                ProjectTotalMarks = moduleinfo.assessmentscore.ProjectTotalMarks
                }
                // New Report - V2 - Question and Answer
                // total_no_of_question = moduleinfo.queryQuestion.total_no_of_question
                // question_score = moduleinfo.queryQuestion.question_score
                // 
                //Old Report - V1
                // VILTcount += moduleinfo.VILT.VILTattendanceCount
                // VILTsessioncount += moduleinfo.VILT.VILTsessionCount
                // numberofpost += moduleinfo.collaboration.numberofpost
                // collabarationscoreweek += moduleinfo.collaboration.collabarationscoreweek   
                // sumofprojectScore += moduleinfo.assessmentscore.scorefield2    
                // if(moduleinfo.VILT.VILTattendanceCount !== 0)
                // {
                //      VILTcompletedcount ++       
                // }                         
                  
            }
            //#8665 - VILT Score bug fix --> Old Report - V1
            // let totalVILT = VILTcompletedcount / VILTsessioncount
            // if(!Number.isNaN(totalVILT)){
            //     VILTscore = parseFloat((totalVILT*100).toFixed(2))
            // }   
            //
            var first = element.moduledetails[0]
            assesment.push({
                "Userid": element.userid,
                "ProjectScore":    sumofprojectScore,
                "ProjectMarksobtained":  ProjectMarksobtained,
                "ProjectTotalMarks":  ProjectTotalMarks,
                "preAssessmentAttendanceStatus": first.assessmentscore.preAssessmentAttendanceStatus,
                "AssessmentTest1": (first.assessmentscore.attendanceStatusTest1 == 'Absent') ? 'Ab': first.assessmentscore.scorefield1,
                "AssessmentTest2": (first.assessmentscore.attendanceStatusTest2 == 'Absent') ? 'Ab' : first.assessmentscore.scorefield3,
                "AssessmentTest3": (first.assessmentscore.attendanceStatusTest3 == 'Absent') ? 'Ab' : first.assessmentscore.scorefield4,
                "AssessmentTest1Status" :  first.assessmentscore.assessmentTest1Status
                        })
            var last = element.moduledetails[element.moduledetails.length - 1]
            const SelflearningDuration =  MinutestoHours(TotalCompletedDuration);
            // const VILTDurationSpent =  MinutestoHours(VILTcount);
            finalarray.push({
                "ModuleName": last.modulename,
                "Learnername": element.emailDetails.full_name,
                "email": element.emailDetails.emailObject.email,
                "Userid": element.userid,
                "course_credit": element.course_credit,
                "selflearningscore": parseFloat(selflearningscore.toFixed(2)),
                "SelfLearningTopicCompletion": selflearningcompleted + '/' + overalltopic,
                "SelfLearningDurationSpent": SelflearningDuration,
                // "VILTAttended": VILTcompletedcount + '/' + VILTsessioncount,
                // "VILTDurationSpent":VILTDurationSpent,           
                // "VILTSessionScore": VILTscore,
                // "CollaborationPost": numberofpost,
                // "CollaborationScore": parseFloat(collabarationscoreweek.toFixed(2)),
                // Question and Answer
                // "QueryResolutionPost": total_no_of_question,
                // "QueryResolutionScore": parseFloat(question_score.toFixed(2)),
                //
                "LearningProcessScore": last.LPScore,              
                "Finalscore": element.finalscore.rawscore,
                "GradePoint": element.finalscore.gradepoint,
                "GradeLetter": element.finalscore.grade,
                "preAssessmentObtainedScore":  first.assessmentscore.preAssessmentObtainedScore ? first.assessmentscore.preAssessmentObtainedScore: 0,
                "preAssessmentOutOfScore":first.assessmentscore.preAssessmentOutOfScore ? first.assessmentscore.preAssessmentOutOfScore: 0, 
                "Test1Marksobtained":  first.assessmentscore.test1ObtainedScore ? first.assessmentscore.test1ObtainedScore: 0,
                "Test1TotalMarks":first.assessmentscore.test1OutOfScore ? first.assessmentscore.test1OutOfScore: 0,
                "Test2Marksobtained": first.assessmentscore.test2ObtainedScore ? first.assessmentscore.test2ObtainedScore:0,
                "Test2TotalMarks": first.assessmentscore.test2OutOfScore? first.assessmentscore.test2OutOfScore: 0,
                "Test3Marksobtained":first.assessmentscore.test3ObtainedScore? first.assessmentscore.test3ObtainedScore:0,
                "Test3TotalMarks": first.assessmentscore.test3OutOfScore? first.assessmentscore.test3OutOfScore:0
            })          
        })
        var arr3 = _.merge(_.keyBy(finalarray, 'Userid'), _.keyBy(assesment, 'Userid'));
        var finalvalues = _.values(arr3);            
        if (responsedata) {
            return { success: true, message: finalvalues };
        }
        else {
            return { success: false, message: "There is no more record." };
        }
    } catch (error) {
        if (error && error.code == 'ECONNREFUSED') {
            return { success: false, message: 'Dataservice not running' }
        } else {
            return { success: false, message: error }
        }
    }
}
let UserGradingReport = async (params) => {
    try {
        let matchData = {
            database: 'user',
            model: 'grading_report',
            docType: 1,

            query: [
                {
                    $match: {
                        $and: [{ "batchid": params.batchid, "courseid": params.courseid,"userid": params.userid }]                    }
                },
                {
                    $lookup: {
                        from: "users_v2",
                        localField: "userid",
                        foreignField: "user_id",
                        as: "emailDetails"
                    }
                },
                { $unwind: "$emailDetails" },]
        }
        let matchResponse = await invoke.makeHttpCall("post", "aggregateData", matchData);
        let responsedata = matchResponse.data
        let Modulearray = []
        let userinfo = {}
        responsedata.forEach(element => {           
            // var selflearningcompleted = 0
            // var no_of_topic = 0
            // var VILTcount = 0
            // var VILTsessioncount = 0
            // var numberofpost = 0 
            var startdateutc = moment(element.batchstartdate);     
            var batchstartdate = startdateutc.tz("Asia/Calcutta|Asia/Kolkata").format('DD-MM-YYYY hh:mm:ss')
            var enddateutc = moment(element.batchstartdate)
            var batchenddate = enddateutc.tz("Asia/Calcutta|Asia/Kolkata").format('DD-MM-YYYY hh:mm:ss')
                userinfo.learnerName=element.emailDetails.full_name
                userinfo.batchName=element.batchname
                userinfo.batchstartdate=batchstartdate
                userinfo.batchenddate=batchenddate
                userinfo.moduleCount=element.moduledetails.length  
            // for (const moduleinfo of element.moduledetails) {
                // selflearningcompleted += moduleinfo.selflearning.Completedfortheweek
                // no_of_topic += moduleinfo.selflearning.no_of_topic
                // VILTcount += moduleinfo.VILT.VILTattendanceCount
                // VILTsessioncount += moduleinfo.VILT.VILTsessionCount
                // numberofpost += moduleinfo.collaboration.numberofpost
            // }
           element.moduledetails.forEach(last =>{          
            Modulearray.push({
                "ModuleName" : last.modulename,
                "NoofModules":last.no_of_module,
                "DurationMins": last.selflearning.actualtopicduration,  
                "CompletedModules": last.selflearning.Completedfortheweek,            
                "ActualMins": last.selflearning.completedtopicduration,
                "PendingWeek":last.selflearning.pendingfortheweek,
                "Score" : last.selflearning.selflearningscore,
                // "NoofSessions": last.VILT.VILTsessionCount,
                // "VILTDurationMins": last.VILT.VILTdurationCount,
                // "VILTattendance": last.VILT.VILTattendanceCount,
                // "VILTscore": last.VILT.VILTscore,
                // "Referencepointmins": last.collaboration.referencepointmins,
                // "loginactivitytime": last.collaboration.loginactivitytime,
                // "referencepointpost": last.collaboration.referencepointpostmins,
                // "Numberofpost": last.collaboration.numberofpost,
                // "bonusscorebyfaculty": last.collaboration.bonusscorebyfaculty,
                // "collabarationscoreweek": last.collaboration.collabarationscoreweek,               
                // "pendingactivity": last.pendingactivity,
                // "learningeffort":last.learningeffort,
                // "pointsearned":last.pointsearned,
                // Question and Answer
                // "QueryResolutionPost": last.queryQuestion.total_no_of_question,
                // "QueryResolutionScore": last.queryQuestion.question_score,
                //
                "LPScore" :last.LPScore,                
                "ProjectScore": last.assessmentscore.scorefield2,
                "AssessmentTest1": last.assessmentscore.scorefield1,
                "AssessmentTest2": last.assessmentscore.scorefield3,
                "AssessmentTest3": last.assessmentscore.scorefield4,
                "rawscore" : element.finalscore.rawscore,
                "gradepoint" : element.finalscore.gradepoint,
                "grade" : element.finalscore.grade,
                "GPscore" : element.GPscore           
            })
        })          
                userinfo.moduledetails=Modulearray
                return userinfo      
        })
        var managereport  =_.omit(userinfo, "UserDetails")  
        if (responsedata) {
            return { success: true, message: managereport };
        }
        else {
            return { success: false, message: "There is no more record." };
        }
    } catch (error) {
        if (error && error.code == 'ECONNREFUSED') {
            return { success: false, message: 'Dataservice not running' }
        } else {
            return { success: false, message: error }
        }
    }
}

let APIVersion2_newGradingCalculation = async(params)=>{
    try{
        // fetch configuration Formula Data from formuld_grading_report collection
        let readDataformula = {
            database: 'user',
            model: 'formula_grading_report',
            docType: 1,
            query : {is_active : true}
        };
        let formulaData = await invoke.makeHttpCall("post", "readData", readDataformula);
        if (formulaData && formulaData.data && formulaData.data.length != 0) {
            //code for New Calculation
            let configField1=0,configField3=0;
            if (params.selflearning_totalweeks > 0){
                configField1 = parseInt(params.selflearning_totalweeks)
            }else{
                configField1 = formulaData.data[0].config_setting.configField1
            }
            if (params.colloboration_totalweeks > 0){
                configField3 = parseInt(params.colloboration_totalweeks)
            }else{
                configField3 = formulaData.data[0].config_setting.configField1
            }
            let configField2 = formulaData.data[0].config_setting.configField2
            // let configField4 = formulaData.data[0].config_setting.configField4
            let gradeSetting = formulaData.data[0].grade_setting
            // let QA_setting = formulaData.data[0].QA_setting

            // Fetch Record only for Batch End Date equal to today date
            let matchjson={};
            if (params.courseid && params.userid && params.batchid) {
                matchjson = { "batchid": params.batchid , "courseid": params.courseid , "userid": params.userid}
            }else if (params.courseid && params.batchid) {
                matchjson = { "batchid": params.batchid , "courseid": params.courseid }
            }else {
                matchjson = { "batchid": params.batchid }
            }
            let postdata = {
                database: 'user',
                model: 'grading_report',
                docType: 1,
                query : matchjson
                // query : {batchid:"357829539022999",courseid:"0mxjldvc",userid:"f58rnq"}
            };
            let responseDataOld = await invoke.makeHttpCall("post", "readData", postdata);
            if (responseDataOld && responseDataOld.data && responseDataOld.data.length != 0) {
                //Group module by Week************************
                let responseWeek = await APIVersion2_GroupByWeek(params, responseDataOld.data, formulaData.data)
                // if (responseWeek.data && responseWeek.data.length>0){
                //     responseData.data[0].moduledetails = responseWeek.data
                // }
                let postdata_Updated = {
                    database: 'user',
                    model: 'grading_report',
                    docType: 1,
                    query : matchjson
                    // query : {batchid:"357829539022999",courseid:"0mxjldvc",userid:"f58rnq"}
                };
                let responseData = await invoke.makeHttpCall("post", "readData", postdata_Updated);
                if (responseData && responseData.data && responseData.data.length != 0) {
                    //////////////////////
                    for (const element of responseData.data){
                        let scorefield1=0,scorefield2=0,scorefield3=0,scorefield4=0,FinalscoreTOTAL=0,FloatLPSscore=0,totalWeekScore=0;
                        // ########## New Course Report Calculation################
                        for (const modulekey of element.moduledetails) {
                            let module_selflearning_percentange =0;
                            modulekey.selflearning.topicLevelData.map(topicKey=>{
                            // =SUM(D9/C9*0.5,IF((E9/B9*0.5)>0.5,0.5,(E9/B9*0.5))) -> Self Learning Score field Logic
                            // =SUM(C9*0.5,IF((D9/B9*0.5)>0.5,0.5,(D9/B9*0.5))---> autaulmins, topic completed, completed Mins
                                let leftRow = (topicKey.is_completed_topic)*0.5
                                let rightRow = 0;
                                if ((topicKey.completed_topic_mins/topicKey.actual_topic_mins*0.5)>0.5){
                                    rightRow = 0.5
                                }
                                else{
                                    rightRow = (topicKey.completed_topic_mins/topicKey.actual_topic_mins*0.5)
                                }
                                if(Number.isNaN(leftRow)){
                                    leftRow = 0
                                }
                                if(Number.isNaN(rightRow)){
                                    rightRow = 0
                                }
                                let selfLearningSum = leftRow + rightRow
                                selfLearningSum = parseFloat(selfLearningSum.toFixed(2)) 
                                module_selflearning_percentange+=selfLearningSum*100
                                // <<<<<<<<<<<<< SelfLearning Score logic end >>>>>>>>>>>>>>>>>>>
                            })
                            // =AVERAGE(E9:E13)  --> self learning Percentage Calculation
                            if(module_selflearning_percentange>0){
                                modulekey.selflearning.selflearningpercentage = parseFloat((module_selflearning_percentange / modulekey.selflearning.no_of_topic).toFixed(0))
                            }
                            if(modulekey.selflearning.selflearningpercentage===undefined || modulekey.selflearning.selflearningpercentage===Infinity){
                                modulekey.selflearning.selflearningpercentage = 0
                            }  
                            // =E14*($B$2/$B$1)  --> Self Learning Score for the week  Calculation
                            if(modulekey.selflearning.selflearningpercentage>0){
                                modulekey.selflearning.selflearningscore = (modulekey.selflearning.selflearningpercentage.toFixed(0)/100)*(configField2/configField1)
                            }
                            if(modulekey.selflearning.selflearningscore===undefined || modulekey.selflearning.selflearningscore === Infinity){
                                modulekey.selflearning.selflearningscore = 0
                            } 
                            // cumlative of selflearning score -> Total Self Learning Score (Cumulative) Calculation Logic                        
                            totalWeekScore+=modulekey.selflearning.selflearningscore
                            modulekey.weekScore = modulekey.selflearning.selflearningscore
                            // <<<<<<<<<<<<< WeekScore Logic end >>>>>>>>>>>>>>>>>>>

                            // <<<<<<<<<<<<<<<<<<<<<<<<<<<<QA Score logic Calculation>>>>>>>>>>>>>>>>>>>>>>>>
                            // let totQuestion = modulekey.queryQuestion.total_no_of_question
                            // let QA_score=0, QA_percentage=0;
                            // if (QA_setting){
                            //     for (const QAElement of QA_setting){
                            //         let splitStr = QAElement.no_of_questions.split('-')
                            //         if (splitStr.length==2 && totQuestion>0){
                            //             if(inRange(totQuestion, parseInt(splitStr[0]), parseInt(splitStr[1])) == true){
                            //                 QA_score += QAElement.score
                            //                 QA_percentage += QAElement.percentage
                            //                 break
                            //             }
                            //         }else{
                            //             break
                            //         }
                            //     }
                            //     modulekey.queryQuestion.question_score = QA_score
                            //     modulekey.queryQuestion.question_percentage = QA_percentage
                            // }
                            // <<<<<<<<<<<<< QuestionScore Logic end >>>>>>>>>>>>>>>>>>>

                            // =J11+K9 -> LPScore Field Calculation Logic   
                            let LPScoreSum = totalWeekScore // +  modulekey.queryQuestion.question_score 
                            FloatLPSscore = parseFloat(LPScoreSum.toFixed(2))
                            modulekey.LPScore = FloatLPSscore
                            // <<<<<<<<<<<<< LP Score Logic end >>>>>>>>>>>>>>>>>>>
                            // Assessment and project calculation
                            scorefield1+=modulekey.assessmentscore.scorefield1
                            scorefield2+=modulekey.assessmentscore.scorefield2
                            scorefield3+=modulekey.assessmentscore.scorefield3
                            scorefield4+=modulekey.assessmentscore.scorefield4
                        }
                        // Final Score Calculation
                        FinalscoreTOTAL+=FloatLPSscore+scorefield1+scorefield2+scorefield3+scorefield4
                        let graderawScore = parseFloat(FinalscoreTOTAL.toFixed(2))
                        element.finalscore.rawscore = graderawScore
                        // gradeSetting Calculation
                        let gradeValue="", gradePoint=0;
                        if (gradeSetting){
                            for (const gradeElement of gradeSetting){
                                let splitStr = gradeElement.rawscore.split('-')
                                if (splitStr.length==2){
                                    if(inRange(graderawScore, parseInt(splitStr[0]), parseInt(splitStr[1])) == true){
                                        gradeValue = gradeElement.grade
                                        gradePoint = gradeElement.gradepoint
                                        break
                                    }else{
                                        if (graderawScore>=0 && graderawScore<1){
                                            let findgrade = _.find(gradeSetting,{"rawscore" : "0.9-0"})
                                            if(findgrade!=-1){
                                                gradeValue = findgrade.grade
                                                gradePoint = findgrade.gradepoint
                                            }
                                        }
                                    }
                                }
                            }
                            element.finalscore.grade = gradeValue
                            element.finalscore.gradepoint = gradePoint
                        }
                        // Insert score calculation Data to Grading Report Collection
                        let UpdatedData = {
                            database: 'user',
                            model: 'grading_report',
                            docType: 0,
                            query: element
                        };
                        await invoke.makeHttpCall("post", "insert", UpdatedData);
                    }
                    return {success : true , message : "Score Calculated Successfully!"}
                }
            }else{
                return {success : true , message : 'No data!'}
            }
        }
    }catch(error){
        return {success : false , message : error}
    }
    
}

let getweekSetting = async(formulaData, weekSettingArray)=>{
    let iszeroweek = formulaData[0].week_setting.map(settingObj=>{
        if(settingObj.week_1==1){
            weekSettingArray.push("1")
        }
        if(settingObj.week_2==1){
            weekSettingArray.push("2")
        }
        if(settingObj.week_3==1){
            weekSettingArray.push("3")
        }
        if(settingObj.week_4==1){
            weekSettingArray.push("4")
        }
        if(settingObj.week_5==1){
            weekSettingArray.push("5")
        }
        if(settingObj.week_6==1){
            weekSettingArray.push("6")
        }
        if(settingObj.week_7==1){
            weekSettingArray.push("7")
        }
        if(settingObj.week_8==1){
            weekSettingArray.push("8")
        }
        if(settingObj.week_9==1){
            weekSettingArray.push("9")
        }
        if(settingObj.week_10==1){
            weekSettingArray.push("10")
        }
        if(settingObj.week_11==1){
            weekSettingArray.push("11")
        }
        if(settingObj.week_12==1){
            weekSettingArray.push("12")
        }
        if(settingObj.week_13==1){
            weekSettingArray.push("13")
        }
        if(settingObj.week_14==1){
            weekSettingArray.push("14")
        }
        if(settingObj.week_15==1){
            weekSettingArray.push("15")
        }
        if(settingObj.week_16==1){
            weekSettingArray.push("16")
        }

    })
    return weekSettingArray
}

let APIVersion2_GroupByWeek = async(params,gradingData, formulaData)=>{
    try{
        if (gradingData && gradingData.length>0){
            let weekSettingArray = []
            let getweekSettingObj = await getweekSetting(formulaData, weekSettingArray)
            for (const element of gradingData){
                let tempArray = []
                var output = _.groupBy(element.moduledetails,'week')
                let courseArray = _.map(output, (objNew) => {
                    let no_of_topic=0,actualtopicduration=0,completedtopicduration=0,Completedfortheweek=0,selflearningscore=0,selflearningpercentage=0,pendingfortheweek=0,
                    scorefield1=0,scorefield2=0,scorefield3=0,scorefield4=0;
                    let indexList = []
                    let topicLevelData = []
                    objNew.map(objNew1 => {
                        const index = objNew.indexOf(objNew1);
                        indexList.push(index)
                        if (objNew1.selflearning.selflearningpercentage==undefined){
                            objNew1.selflearning.selflearningpercentage = 0
                        }
                        if (getweekSettingObj && getweekSettingObj.length>0){
                            let iszeroweek = getweekSettingObj.includes(objNew1.week)
                            if (iszeroweek) {
                                no_of_topic += 0
                                completedtopicduration += 0
                                actualtopicduration += 0
                                Completedfortheweek += 0
                                selflearningscore += 0
                                selflearningpercentage += 0
                            }else{
                                no_of_topic += objNew1.selflearning.no_of_topic
                                completedtopicduration += objNew1.selflearning.completedtopicduration
                                actualtopicduration += objNew1.selflearning.actualtopicduration
                                Completedfortheweek += objNew1.selflearning.Completedfortheweek
                                selflearningscore += objNew1.selflearning.selflearningscore
                                selflearningpercentage += objNew1.selflearning.selflearningpercentage
                                topicLevelData = [...topicLevelData,...objNew1.selflearning.topicLevelData]
                            }
                        }else{
                            no_of_topic += objNew1.selflearning.no_of_topic
                            completedtopicduration += objNew1.selflearning.completedtopicduration
                            actualtopicduration += objNew1.selflearning.actualtopicduration
                            Completedfortheweek += objNew1.selflearning.Completedfortheweek
                            selflearningscore += objNew1.selflearning.selflearningscore
                            selflearningpercentage += objNew1.selflearning.selflearningpercentage
                            topicLevelData = [...topicLevelData,...objNew1.selflearning.topicLevelData]
                        }
                        scorefield1+= objNew1.assessmentscore.scorefield1
                        scorefield2+= objNew1.assessmentscore.scorefield2
                        scorefield3+= objNew1.assessmentscore.scorefield3
                        scorefield4+= objNew1.assessmentscore.scorefield4
                        //
                        objNew1.selflearning.no_of_topic = no_of_topic
                        objNew1.selflearning.actualtopicduration = actualtopicduration
                        objNew1.selflearning.completedtopicduration = completedtopicduration
                        objNew1.selflearning.Completedfortheweek = Completedfortheweek
                        objNew1.selflearning.selflearningscore = selflearningscore
                        objNew1.selflearning.selflearningpercentage = selflearningpercentage
                        objNew1.selflearning.topicLevelData = topicLevelData
                        objNew1.assessmentscore.scorefield1 = scorefield1
                        objNew1.assessmentscore.scorefield2 = scorefield2
                        objNew1.assessmentscore.scorefield3 = scorefield3
                        objNew1.assessmentscore.scorefield4 = scorefield4   
                        //
                    })
                    for(const indexRem of indexList){
                        if (indexRem < (indexList.length -1)){
                            objNew.splice(indexRem, 1);
                        }
                    }
                })    
                _.values(output).map(elementOut=>{
                    tempArray.push(elementOut[0])
                })
                // Insert score calculation Data to Grading Report Collection
                element.moduledetails = tempArray
                let UpdatedData = {
                    database: 'user',
                    model: 'grading_report',
                    docType: 0,
                    query: element
                };
                await invoke.makeHttpCall("post", "insert", UpdatedData);
            }
            return {success : true , data : tempArray}
        }
    }catch(error){
        return {success : false , message : error}
    }
}

let APIVersion2_CourseReportViewLearner = async(params, formulaData)=> {
    try{
        let LearnerArray = [];        
        if (formulaData && formulaData.data && formulaData.data.length != 0) {
            //
            var readReportdata = {
                database: 'user',
                model: 'grading_report',
                docType: 1,
                query: {batchid:params.batchid, courseid: params.courseid, userid: params.userid}
            };
            var d = new Date();
            var offset = (new Date().getTimezoneOffset() / 60) * -1;
            var currentTime = new Date(d.getTime() + offset);
            let reportData = await invoke.makeHttpCall("post", "readData", readReportdata);
            if (reportData && reportData.data && reportData.data.length!=0){
                // 1. find First Monday and get the date
                function getDates(startDate, stopDate) {
                    var dateArray = [];
                    var currentDate = moment(startDate);
                    var endDate = moment(stopDate);
                    while (currentDate <= endDate) {
                        let startDayNew = moment(currentDate).format('dddd');
                        if (startDayNew=='Monday'){
                            dateArray.push(moment(currentDate).format('YYYY-MM-DD'), startDayNew)
                            break
                        }
                        currentDate = moment(currentDate).add(1, 'days');
                    }
                    return dateArray;
                }
                
                let batchstartdate = moment(reportData.data[0].batchstartdate);
                let batchenddate = moment(reportData.data[0].batchenddate);
                // let limitDate = moment(batchstartdate).add(5,"hours").format('YYYY-MM-DD');
                // let GTEdate = moment(limitDate).add(30,"minutes").format('YYYY-MM-DD');
                // let LTEDate = moment(batchenddate).add(5,"hours").format('YYYY-MM-DD');
                // LTEDate = moment(LTEDate).add(30,"minutes").format('YYYY-MM-DD');
                // // let differencedays = moment(LTEDate).diff(moment(GTEdate), "days")
                
                let GTEdate = batchstartdate.tz('Asia/Kolkata').format('YYYY-MM-DD')
                let LTEDate = batchenddate.tz('Asia/Kolkata').format('YYYY-MM-DD')
                let startDay = moment(GTEdate).format('dddd');
                let endDay = moment(LTEDate).format('dddd');
                let TempStartDate;
                // if (startDay != 'Monday'){
                //     let StopDate = moment(GTEdate).add(7,"days").format('YYYY-MM-DD');
                //     TempStartDate = await getDates(GTEdate, StopDate)
                // }else{
                TempStartDate = [GTEdate]
                // }
                let AllDatesArray = await getAllWeeks(TempStartDate[0], LTEDate)
                let StructuredArray=[];
                if (AllDatesArray && AllDatesArray.length>0){
                    let TodayDate = moment(currentTime).format('YYYY-MM-DD');
                    AllDatesArray.forEach(element => {
                        let WeekStatus='';
                        let differencedays = moment(TodayDate).diff(moment(element), "days")
                        if (TodayDate < element){
                            WeekStatus = 'YetToStart'
                        }else if (TodayDate == element){
                           WeekStatus = 'Active'
                        }else if (TodayDate > element){
                            if (differencedays < 7){
                                WeekStatus = 'Active'
                            }else{
                                WeekStatus = 'Completed'
                            }
                        }
                        StructuredArray.push(WeekStatus)
                    })
                  
                }
                //
                //function restructuring JSON
                function getFields_V2(data, field, configobj, WeekStatusObj, newParams) {
                    var output = [];
                    let input = data.moduledetails
                    let scorefield1=0, scorefield2=0, scorefield3=0, scorefield4=0, LPScore=0, overAllScore={};
                    let finalSCORE={
                        "grade" : "",
                        "gradepoint" : 0,
                        "rawscore" : 0
                    };
                    if (newParams.refresh === false || newParams.refresh === "false"){
                        newParams.refresh = false
                    }
                    // for (var i=0; i < input.length ; ++i){
                    let i=0;
                    let graderawScoreTotal=0,gradeValueTotal="",gradePointTotal=0;
                    let scorefield5=0,scorefield6=0,scorefield7=0,scorefield8=0;
                    let total_no_of_topics_actual=0,total_no_of_topics_completed=0,total_no_of_duration=0,selflearning_points_score=0,selflearning_points_percentage=0;
                    let QA_total_no_of_quetions=0,QA_points_score=0,QA_points_percentage=0;
                    let weeks_completed_count=0;
                    input.forEach(async(inputElement)=>{
                        let InsertZeroValue=false;
                        if(WeekStatusObj[i]==undefined){
                            WeekStatusObj[i] = 'YetToStart'
                        }
                        if(input[i].updatedDocument==undefined){
                            input[i].updatedDocument = false
                        }
                        // if (WeekStatusObj[i] === 'YetToStart' && !input[i].updatedDocument && newParams.refresh==false){
                        //     InsertZeroValue=true
                        // }
                        if (field == "finalScore"){
                            if (InsertZeroValue === true){
                                i+=1
                            }else{
                                let modulekey = input[i]
                                if (modulekey) {
                                    //variable initialize to Zero value
                                    let FinalscoreTOTAL=0,FloatLPSscore=0;
                                    let gradeSetting = configobj.grade_setting
                                    scorefield5+=modulekey.assessmentscore.scorefield1
                                    scorefield6+=modulekey.assessmentscore.scorefield2
                                    scorefield7+=modulekey.assessmentscore.scorefield3
                                    scorefield8+=modulekey.assessmentscore.scorefield4
                                    FloatLPSscore += modulekey.LPScore
                                    ///////////////////////////////////// Final Score Calculation
                                    FinalscoreTOTAL = FloatLPSscore+scorefield5+scorefield6+scorefield7+scorefield8
                                    let graderawScore = parseFloat(FinalscoreTOTAL.toFixed(2))
                                    graderawScoreTotal= graderawScore
                                    // gradeSetting Calculation
                                    let gradeValue="", gradePoint=0;
                                    if (gradeSetting){
                                        for (const gradeElement of gradeSetting){
                                            let splitStr = gradeElement.rawscore.split('-')
                                            if (splitStr.length==2){
                                                if(inRange(graderawScoreTotal, parseInt(splitStr[0]), parseInt(splitStr[1])) == true){
                                                    gradeValue = gradeElement.grade
                                                    gradePoint = gradeElement.gradepoint
                                                    break
                                                }else{
                                                    if (graderawScoreTotal>=0 && graderawScoreTotal<1){
                                                        let findgrade = _.find(gradeSetting,{"rawscore" : "39-0"})
                                                        if(findgrade!=-1){
                                                            gradeValue = findgrade.grade
                                                            gradePoint = findgrade.gradepoint
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                        gradeValueTotal= gradeValue
                                        gradePointTotal= gradePoint
                                    }
                                }
                                finalSCORE.rawscore = parseFloat(graderawScoreTotal.toFixed(2))
                                finalSCORE.grade = gradeValueTotal
                                finalSCORE.gradepoint = gradePointTotal
                                i+=1
                            }
                        }
                        else if (field == "assessmentscore"){
                            if (InsertZeroValue === true){
                                scorefield1+=0
                                scorefield2+=0
                                scorefield3+=0
                                scorefield4+=0
                            }else{
                                scorefield1+=input[i][field].scorefield1
                                scorefield2+=input[i][field].scorefield2
                                scorefield3+=input[i][field].scorefield3
                                scorefield4+=input[i][field].scorefield4
                            }
                            i+=1;
                        }else{
                            if (field == "selflearning"){
                                if (InsertZeroValue === true){
                                    input[i][field].no_of_topic = 0
                                    input[i][field].actualtopicduration = 0
                                    input[i][field].completedtopicduration = 0
                                    input[i][field].pendingfortheweek = 0
                                    input[i][field].Completedfortheweek = 0
                                    input[i][field].selflearningscore = 0
                                    input[i][field].selflearningpercentage = 0
                                    input[i][field].calculation = configobj.coursereport_formula_setting.selflearning
                                    input[i][field].week = "Week " + input[i].week
                                    input[i][field].modulestatus = input[i].modulestatus
                                    input[i][field].WeekStatus = WeekStatusObj[i]
                                    input[i][field].updatedDocument = false // updating selflearning
                                    input[i].updatedDocument = false //updating module wise
                                    input[i].weekScore=0
                                }else{
                                    input[i][field].calculation = configobj.coursereport_formula_setting.selflearning
                                    input[i][field].week = "Week " + input[i].week
                                    input[i][field].modulestatus = input[i].modulestatus
                                    input[i][field].WeekStatus = WeekStatusObj[i]
                                    input[i][field].updatedDocument = true // updating selflearning
                                    input[i].updatedDocument=true //updating module wise
                                }
                                output.push(input[i][field]);
                                i+=1;
                            }
                            // else if (field == "queryQuestion"){
                            //     // if (InsertZeroValue === true){
                            //     //     input[i][field].week = "Week " + input[i].week
                            //     //     input[i][field].question_score = 0
                            //     //     input[i][field].question_percentage = 0
                            //     //     input[i][field].calculation = configobj.coursereport_formula_setting.queryQuestion
                            //     //     input[i][field].modulestatus = input[i].modulestatus
                            //     //     input[i][field].WeekStatus = WeekStatusObj[i]
                            //     //     input[i][field].updatedDocument = false
                            //     //     input[i].updatedDocument=false
                            //     // }else{
                            //     input[i][field].calculation = configobj.coursereport_formula_setting.queryQuestion
                            //     input[i][field].week = "Week " + input[i].week
                            //     input[i][field].modulestatus = input[i].modulestatus
                            //     input[i][field].WeekStatus = WeekStatusObj[i]
                            //     if(!InsertZeroValue){
                            //         input[i][field].updatedDocument = true
                            //         input[i].updatedDocument=true
                            //     }
                            //     output.push(input[i][field]);
                            //     i+=1;
                            // }
                            else if (field == "LPScore"){
                                if (InsertZeroValue === true){
                                    LPScore+= 0
                                }else{
                                    LPScore = input[i][field]
                                }
                                output.push(input[i][field]);
                                i+=1;
                            }
                            // else if (field == "overAllScore"){
                            //     if (InsertZeroValue === true){
                            //         overAllScore.selflearningscore += 0
                            //         overAllScore.queryQuestionscore += 0
                            //     }else{
                            //         overAllScore.selflearningscore = input[i]["selflearning"].selflearningscore
                            //         overAllScore.queryQuestionscore = input[i]["queryQuestion"].question_score
                            //     }
                            //     output.push(input[i][field]);
                            //     i+=1;
                            // }
                            else if (field == "selfLearning_Card"){
                                if (InsertZeroValue === true){
                                    total_no_of_topics_actual += 0
                                    total_no_of_topics_completed += 0
                                    total_no_of_duration +=0
                                    selflearning_points_score +=0
                                    selflearning_points_percentage +=0
                                }else{
                                    total_no_of_topics_actual += input[i]["selflearning"].no_of_topic
                                    total_no_of_topics_completed += input[i]["selflearning"].Completedfortheweek
                                    total_no_of_duration += input[i]["selflearning"].completedtopicduration
                                    selflearning_points_score += input[i]["selflearning"].selflearningscore
                                    selflearning_points_percentage += input[i]["selflearning"].selflearningpercentage
                                    if(input[i]["selflearning"].WeekStatus == "Completed"){
                                        weeks_completed_count+=1
                                    }
                                }
                                output.push(input[i][field]);
                                i+=1;
                            }
                            // else if (field == "QA_Card"){
                            //     if (InsertZeroValue === true){
                            //         QA_total_no_of_quetions += 0
                            //         QA_points_score += 0
                            //         QA_points_percentage +=0
                            //     }else{
                            //         QA_total_no_of_quetions = input[i]["queryQuestion"].total_no_of_question
                            //         QA_points_score = input[i]["queryQuestion"].question_score
                            //         QA_points_percentage = input[i]["queryQuestion"].question_percentage
                            //     }
                            //     output.push(input[i][field]);
                            //     i+=1;
                            // }
                        }
                     //increase index value
                    })
                    if (field == "finalScore"){
                        return finalSCORE
                    }
                    // else if (field == "overAllScore"){
                    //     return overAllScore
                    // }
                    else if (field == "LPScore"){
                        return { "LPScore":LPScore,"outofLPscore":configobj.score_setting.outofLPScore}
                    }
                    else if (field == "assessmentscore"){
                        var ia1status = (reportData.data[0].moduledetails[0].assessmentscore.test1ObtainedScore != '-') ? 'Passed' : ''
                        return {
                        "test1":scorefield1, "outoftest1":configobj.assessment_setting.scoreconfig1, "project":scorefield2,
                        "outofproject":configobj.assessment_setting.scoreconfig2, "test2":scorefield3,
                        "outoftest2":configobj.assessment_setting.scoreconfig3, "test3":scorefield4,
                        "outoftest3":configobj.assessment_setting.scoreconfig4,
                        "preAssessmentObtainedScore" : reportData.data[0].moduledetails[0].assessmentscore.preAssessmentObtainedScore,
                        "test1ObtainedScore" : reportData.data[0].moduledetails[0].assessmentscore.test1ObtainedScore,
                        "test2ObtainedScore" : reportData.data[0].moduledetails[0].assessmentscore.test2ObtainedScore,
                        "test3ObtainedScore" : reportData.data[0].moduledetails[0].assessmentscore.test3ObtainedScore,
                        "test1OutOfScore" : reportData.data[0].moduledetails[0].assessmentscore.test1OutOfScore,
                        "preAssessmentOutOfScore" : reportData.data[0].moduledetails[0].assessmentscore.preAssessmentOutOfScore,
                        "test2OutOfScore" : reportData.data[0].moduledetails[0].assessmentscore.test2OutOfScore,
                        "test3OutOfScore" : reportData.data[0].moduledetails[0].assessmentscore.test3OutOfScore,
                        "ia1status": ia1status,
                        "attendanceStatusTest1": (reportData.data[0].moduledetails[0].assessmentscore.attendanceStatusTest1) ? reportData.data[0].moduledetails[0].assessmentscore.attendanceStatusTest1 : '',
                        "attendanceStatusTest2": (reportData.data[0].moduledetails[0].assessmentscore.attendanceStatusTest2) ? reportData.data[0].moduledetails[0].assessmentscore.attendanceStatusTest2 : '',
                        "attendanceStatusTest3": (reportData.data[0].moduledetails[0].assessmentscore.attendanceStatusTest3) ? reportData.data[0].moduledetails[0].assessmentscore.attendanceStatusTest3 : '',
                        "preAssessmentAttendanceStatus": (reportData.data[0].moduledetails[0].assessmentscore.preAssessmentAttendanceStatus) ? reportData.data[0].moduledetails[0].assessmentscore.preAssessmentAttendanceStatus : '',
                     };
                    }else if (field == "selfLearning_Card"){
                        var total_weeks = newParams.selflearning_totalweeks?parseInt(newParams.selflearning_totalweeks):14;
                       var selflearning_percentage = parseFloat((selflearning_points_score*configobj.config_setting.configField2).toFixed(2))
                        selflearning_points_percentage = selflearning_percentage/total_weeks;
                        return {"total_no_of_weeks_actual" : Number(newParams.selflearning_totalweeks),
                                "total_no_of_weeks_completed" : weeks_completed_count,
                                "total_no_of_topics_actual" : total_no_of_topics_actual,
                                "total_no_of_topics_completed" : total_no_of_topics_completed,
                                "total_no_of_duration" : total_no_of_duration,
                                "selflearning_points_score" : parseFloat((selflearning_points_score).toFixed(2)),
                                "selflearning_points_percentage" : parseFloat((selflearning_points_percentage).toFixed(2)),
                                "selflearning_out_of_points" : configobj.config_setting.configField2
                            }
                    }else if (field == "QA_Card"){
                        return {
                            "QA_total_no_of_quetions" : QA_total_no_of_quetions,
                            "QA_points_score" : QA_points_score,
                            "QA_points_percentage" : QA_points_percentage,
                            "QA_out_of_points" : configobj.config_setting.configField4,
                            }
                    }else{
                        return output;
                    }
                }
                //end function
                // //Group module by Week
                // let responseWeek = await APIVersion2_GroupByWeek(params, reportData.data, formulaData.data)
                // if (responseWeek.data && responseWeek.data.length>0){
                //     reportData.data[0].moduledetails = responseWeek.data
                // }
                
                let OldFinalScore = reportData.data[0].finalscore
                var selflearningResult = getFields_V2(reportData.data[0], "selflearning", formulaData.data[0],StructuredArray,params);
                // var queryQuestionResult = getFields_V2(reportData.data[0], "queryQuestion", formulaData.data[0],StructuredArray,params);
                var assessmentscoreResult = getFields_V2(reportData.data[0], "assessmentscore", formulaData.data[0],[],params);
                var LPscoreResult = getFields_V2(reportData.data[0], "LPScore", formulaData.data[0],[],params);
                // var overAllScoreResult = getFields_V2(reportData.data[0], "overAllScore", formulaData.data[0],StructuredArray,params);
                var selfLearning_Card_Result = getFields_V2(reportData.data[0], "selfLearning_Card", formulaData.data[0],StructuredArray,params);
                var QA_Card_Result = getFields_V2(reportData.data[0], "QA_Card", formulaData.data[0],StructuredArray,params);
                reportData.data[0].finalscore.calculation = formulaData.data[0].coursereport_formula_setting.finalscore
                reportData.data[0].finalscore.formula = formulaData.data[0].grade_setting
                var finalScoreResult = getFields_V2(reportData.data[0], "finalScore", formulaData.data[0],StructuredArray,params);
                if (finalScoreResult){
                    finalScoreResult.calculation = formulaData.data[0].coursereport_formula_setting.finalscore
                    finalScoreResult.formula = formulaData.data[0].grade_setting
                }
                LearnerArray.push({"userid": params.userid,"batchid": params.batchid,"courseid": params.courseid, "selflearning" : selflearningResult ,
                    // "queryQuestion" : queryQuestionResult,
                    "LPScore" : LPscoreResult,
                    "finalscore": finalScoreResult, "assessmentscore": assessmentscoreResult,
                    "selfLearning_Card" : selfLearning_Card_Result, "QA_Card" : QA_Card_Result}) 
                // Updated DOcument field insertion - only for learner end data showing. based on refresh API and course report
                if (selflearningResult && selflearningResult.length>0){
                    // once the refresh API is called, need to show updated value for YetToStart Week Also
                    if (params.refresh === true || params.refresh === "true"){
                        // restricted the data insertion for normal course report consition, becz zero values should not insert.
                        reportData.data[0].finalscore = OldFinalScore
                        let UpdateAllData = {
                            database: 'user',
                            model: 'grading_report',
                            docType: 0,
                            query: reportData.data[0]
                        };
                        await invoke.makeHttpCall("post", "insert", UpdateAllData); 
                    }
                }
                //end
                return { success : true, data : LearnerArray}
            }else{
                return { success: false, data: [] }
            }
        }else{
            return { success: false, data: [] }
        }
    }catch(error){
        return { success: false, data: error }
    }
}

let APIVersion2_getQueryResolutionReport = async(params) => {
    try{
        // let matchjson = {}
        let matchjson2 = {}
        if (params.userid && params.courseid){
            // matchjson = { userId: params.userid, courseId: params.courseid}
            matchjson2 = { userid: params.userid, courseid: params.courseid, batchid : params.batchid}
        }else{
            // matchjson = { courseId: params.courseid}
            matchjson2 = { courseid: params.courseid, batchid : params.batchid}
        }
        var readReportdata = {
            database: 'user',
            model: 'grading_report',
            docType: 1,
            query: matchjson2
        };
        let resultDataNew =   await invoke.makeHttpCall("post", "readData", readReportdata);
        if (resultDataNew && resultDataNew.data && resultDataNew.data.length > 0) {
                // week Calculation for calculating total no of questions asked by a learner
                let TOCLength = resultDataNew.data[0].moduledetails.length
                let batchstartdate = moment(resultDataNew.data[0].batchstartdate);
                let batchenddate = moment(resultDataNew.data[0].batchenddate);
                // let limitDate = moment(batchstartdate).add(5,"hours").format('YYYY-MM-DD');
                // let GTEdate = moment(limitDate).add(30,"minutes").format('YYYY-MM-DD');
                // let LTEDate = moment(batchenddate).add(5,"hours").format('YYYY-MM-DD');
                // LTEDate = moment(LTEDate).add(30,"minutes").format('YYYY-MM-DD');
                // // let differencedays = moment(LTEDate).diff(moment(GTEdate), "days")
                
                let GTEdate = batchstartdate.tz('Asia/Kolkata').format('YYYY-MM-DD')
                let LTEDate = batchenddate.tz('Asia/Kolkata').format('YYYY-MM-DD')
                
                let AllDatesArray = await getAllWeeks(GTEdate, LTEDate)
                if (AllDatesArray && AllDatesArray.length>0){
                    resultDataNew.data.forEach(async element => {
                        let weekCount = 0
                        let forumData = {
                            database: 'course',
                            model: 'engineersforum',
                            docType: 1,
                            query: [
                                { $match : { userId: element.userid, courseId: element.courseid} },
                                { $addFields: { created_at: { $substr: ["$createdOn", 0, 10] } } }
                            ]
                        }
                        let resultData = await invoke.makeHttpCall("post", "aggregateData", forumData);
                        if (resultData && resultData.data && resultData.data.length > 0) {
                            // element.moduledetails.forEach(elementmodule => {
                            //     if (weekCount < TOCLength){
                            //         element.moduledetails[weekCount].queryQuestion.total_no_of_question = resultData.data.length
                            //     }
                            //     weekCount+=1
                            // })                        
                            if (resultDataNew.data){
                                let UpdateAllData = {
                                    database: 'user',
                                    model: 'grading_report',
                                    docType: 0,
                                    query: element
                                };
                                await invoke.makeHttpCall("post", "insert", UpdateAllData);
                                // return { success: true, message: "Engineer's Forum Data!", data: resultDataNew.data}
                            }else{
                                return { success: false, message: "No data found!", data: [] }
                            }
                        }
                    })
                } else {
                    return { success: false, message: "No data found!", data: [] }
                }
               
        } else {
            return { success: false, message: "No data found!", data: [] }
        }

    }catch(error){
        return { success: false, data: error }
    }
}

let APIVersion2_removebatch = async (params) => {
    try {
        let matchjson={};
        if (params.courseid && params.userid && params.batchid) {
            matchjson = { "batchid": params.batchid , "courseid": params.courseid , "userid": params.userid}
        } else if (params.courseid && params.batchid) {
            matchjson = { "batchid": params.batchid , "courseid": params.courseid }
        } else {
            matchjson = { "batchid": params.batchid }
        }
        var readReportdata1 = {
            database: 'user',
            model: 'grading_report',
            docType: 0,
            query: matchjson
        };
        let queryresult = await invoke.makeHttpCall("post", "removedoc", readReportdata1);       
        return { success: true, message: queryresult.data};
      } catch (error) {
        if(error&&error.code=='ECONNREFUSED'){
            return {success:false,message:'Dataservice not running'}
        }else{
            return {success:false,message:error}
        }      
    }
  }

  let getFormulaGradingReport = async (params) => {
      try{
        const getCourseCreditRes = await getCourseCredit(params)
        // const getCourseCreditRes = { success: true, credit: "IT"}
        if(getCourseCreditRes.success){
            let readDataformula = {
                database: 'user',
                model: 'formula_grading_report',
                docType: 1,
                query : [
                    { $match: {is_active: true}},
                    { $unwind: "$course_id"},
                    { $match: { $or:[{ course_id: params.courseid}, { course_id: "common"}], course_credit: getCourseCreditRes.credit, courseType: getCourseCreditRes.courseType }  }
                   ]
            };
            let formulaData = await invoke.makeHttpCall("post", "aggregateData", readDataformula);
            if(formulaData.data && formulaData.data.length > 0){
                let gradingFormula = []
                formulaData.data.forEach(item=>{
                    if(item.course_id == params.courseid && typeof item.batchId != 'undefined' && item.batchId.length > 0 && item.batchId.includes(params.batchid)){
                        gradingFormula.push(item)
                    }else if(typeof item.batchId != 'undefined' && item.batchId.length > 0 && item.batchId.includes(params.batchid)){
                        gradingFormula.push(item)
                    }
                })
                if(gradingFormula.length === 0){
                    formulaData.data.forEach(item=>{
                        if(item.course_id == 'common'){
                            gradingFormula.push(item)
                        }
                    })                
                }
                if(gradingFormula.length > 0){
                   return { success: true, data: gradingFormula }
                }else{
                    return { success: false, message: "No data found" }
                }
            }
        }else{
            return getCourseCreditRes
        }        
      }catch(error){
        if(error&&error.code=='ECONNREFUSED'){
            return { success: false, message: 'Dataservice not running'}
        }else{
            return { success: false, message: error}
        }
      }    
    }   
let getGradePointNdLetter = (batchStartDate,finalScore)=> {
    const batchDate = new Date(batchStartDate);
    const ugcGradeDate = process.env.ugcGradeDate;
    const getUgcGradeDate = new Date(ugcGradeDate.split('.').reverse().join('-'));
    var gradeObject;
    finalScore = Math.round(finalScore)
    if(batchDate>=getUgcGradeDate ){
        switch (true) {
            case (finalScore >= 91):
                gradeObject = {
                    "gradePoint": 10,
                    "gradeLetter": "O"
                }
                break;
            case (finalScore >= 81):
                gradeObject = {
                    "gradePoint": 9,
                    "gradeLetter": "A+"
                }
                break;
            case (finalScore >= 71):
                gradeObject = {
                    "gradePoint": 8,
                    "gradeLetter": "A"
                }
                break;
            case (finalScore >= 61):
                gradeObject = {
                    "gradePoint": 7,
                    "gradeLetter": "B+"
                }
                break;
            case (finalScore >= 51):
                gradeObject = {
                    "gradePoint": 6,
                    "gradeLetter": "B"
                }
                break;
            case (finalScore >= 40):
                gradeObject = {
                    "gradePoint": 5,
                    "gradeLetter": "C"
                }
                break;
            // case (finalScore <= 39 && finalScore >= 1):
            case (finalScore <= 39):
                gradeObject = {
                    "gradePoint": 0,
                    "gradeLetter": "F"
                }   
                break;
            default:
                gradeObject = {
                    "gradePoint": 0,
                    "gradeLetter": "Ab"
                }
        }     
    }else{
        switch (true) {
            case (finalScore >= 91):
                gradeObject = {
                    "gradePoint": 10,
                    "gradeLetter": "A+"
                }
                break;
            case (finalScore >= 81):
                gradeObject = {
                    "gradePoint": 9,
                    "gradeLetter": "A"
                }
                break;
            case (finalScore >= 71):
                gradeObject = {
                    "gradePoint": 8,
                    "gradeLetter": "B"
                }
                break;
            case (finalScore >= 61):
                gradeObject = {
                    "gradePoint": 7,
                    "gradeLetter": "C"
                }
                break;
            case (finalScore >= 51):
                gradeObject = {
                    "gradePoint": 6,
                    "gradeLetter": "D"
                }
                break;
            case (finalScore >= 40):
                gradeObject = {
                    "gradePoint": 5,
                    "gradeLetter": "E"
                }
                break;
            case (finalScore <= 39):
                gradeObject = {
                    "gradePoint": 0,
                    "gradeLetter": "F"
                }   
                break;
            default:
                gradeObject = {
                    "gradePoint": 0,
                    "gradeLetter": "Ab"
                }
        }
    }   
    return gradeObject  
}
let getCourseCredit = async (params)=>{
    try{
        let readData = {
            database: 'course',
            model: 'courses',
            docType: 1,
            query : [
                { $match: {course_id: params.courseid}},
                { $project: {course_credit: "$courseMetaData.credits", courseType: "$course_type", _id:0}}
                ]
        };
        let readDataRes = await invoke.makeHttpCall("post", "aggregateData", readData);
        if(readDataRes.data && readDataRes.data.length > 0){
            return { success: true, credit: (readDataRes.data[0].course_credit) ? readDataRes.data[0].course_credit : "3", courseType: (readDataRes.data[0].courseType) ? readDataRes.data[0].courseType : "Core Engineering Course" }
        }else{
            return { success: true, credit: "3"}
        }

    }catch(error){
        return { success: false, message: error}
    }
}
let getGradingSelfLearningReportApiRevamp = async (params, batchDetailsData, moduleDetailsData)=>{
    try{
        let matchjson={};
        if (params.userid && params.batchid) {
             matchjson = { "batchid": params.batchid , "user_id": params.userid,"course_id" : params.courseid}
         } else {
             matchjson = { "batchid": params.batchid,"course_id" : params.courseid }
         }
         let [getTopicDetailsData, getModuleDetailsData] = await Promise.all([getTopicDetails(matchjson), getModuleDetails(matchjson)])
         const moduledetailsArrDefault = []
         
            moduleDetailsData.data[0].coursedetails.forEach(el=>{
                if(el.week !== 100){ // 100 => Internal assessment
                moduledetailsArrDefault.push({
                    no_of_module: el.moduledetails.length,
                    modulestatus: "",
                    modulename: el.modulename,
                    week: parseInt(el.week),
                    selflearning: {
                        no_of_topic: 0,
                        actualtopicduration: 0,
                        completedtopicduration: 0,
                        pendingfortheweek: 0,
                        Completedfortheweek: 0,
                        selflearningscore: 0,
                        topicLevelData:[],
                        week : "",
                        weekStatus: "",
                        updatedDocument : false
                    },
                    LPScore: 0,
                    assessmentscore: {
                        scorefield1: 0,
                        scorefield2: 0,
                        scorefield3: 0,
                        scorefield4: 0
                    },
                    // queryQuestion : {
                    //     total_no_of_question : 0,
                    //     question_score : 0,
                    //     question_percentage : 0,
                    //     week : "",
                    //     weekStatus: "",
                    //     updatedDocument : false
                    // },
                })
            }
            })            
         
        
         let responseArray=[]  
         let moduledetailsArr
         for (let element of batchDetailsData.data){   
            moduledetailsArr = []
            //element.ModuleDetails = []
            var moduleDetails = getModuleDetailsData.data.find(el=>{
                return el.userId == element.userid
            })
            if(typeof moduleDetails != 'undefined' && moduleDetails.module.length>0){                
                moduleDetails.module.map(ele => {
                    if(ele.week != "100"){ // 100 => Internal assessment
                    var topicDetails = getTopicDetailsData.data.find(el=>{
                        if(element.userid == el.userId && ele.id == el.moduleId){
                            return el
                        }
                    })
                    // getTopicDetailsData
                    let topicLoop = [] 
                    let i = 0
                    let j = 0
                    let k = 0
                    let totalTopic = 0;
                    let actual_topic_mins=0,module_completed_topic_mins=0,module_actual_topic_mins=0;
                    topicDetails.topic.map(async item => {
                        totalTopic++
                        let is_completed_topic = 0
                        if (item.status === "Passed" || item.status === "completed") {
                            i++
                            is_completed_topic = 1
                        }
                        let roundOffduration1;
                        if(typeof item.session_time != 'undefined'){
                            var timecont = moment.duration(item.session_time).asHours()
                            var decimalTime1 = parseFloat(timecont);
                        decimalTime1 = decimalTime1 * 60 * 60;
                        var hours1 = Math.floor((decimalTime1 / (60 * 60)));
                        decimalTime1 = decimalTime1 - (hours1 * 60 * 60);
                        var minutes1 = Math.floor((decimalTime1 / 60));
                        decimalTime1 = decimalTime1 - (minutes1 * 60);
                        var seconds1 = parseInt(decimalTime1 % 60, 10);
                        if (hours1 < 10) {
                            hours1 = "0" + hours1;
                        }
                        if (minutes1 < 10) {
                            minutes1 = "0" + minutes1;
                        }
                        if (seconds1 < 10) {
                            seconds1 = "0" + seconds1;
                        }
                        var moduleduration1 = "" + hours1 + ":" + minutes1 + ":" + seconds1;          
                        var topicDuration1 = moment.duration(moduleduration1).asMinutes()
                        roundOffduration1 = topicDuration1.toFixed(0)
                        module_completed_topic_mins+=  parseInt(roundOffduration1)
                        }else{
                            roundOffduration1 = 0
                        }
                        
                        let roundOffduration_A;
                        if(typeof item.estimated_time != 'undefined'){
                            actual_topic_mins = moment.duration(item.estimated_time).asHours()  
                            var decimalTime_A = parseFloat(actual_topic_mins);
                        decimalTime_A = decimalTime_A * 60 * 60;
                        var hours_A = Math.floor((decimalTime_A / (60 * 60)));
                        decimalTime_A = decimalTime_A - (hours_A * 60 * 60);
                        var minutes_A = Math.floor((decimalTime_A / 60));
                        decimalTime_A = decimalTime_A - (minutes_A * 60);
                        var seconds_A = parseInt(decimalTime_A % 60, 10);
                        if (hours_A < 10) {
                            hours_A = "0" + hours_A;
                        }
                        if (minutes_A < 10) {
                            minutes_A = "0" + minutes_A;
                        }
                        if (seconds_A < 10) {
                            seconds_A = "0" + seconds_A;
                        }
                        var moduleduration_A = "" + hours_A + ":" + minutes_A + ":" + seconds_A;          
                        var topicDuration_A = moment.duration(moduleduration_A).asMinutes()
                        roundOffduration_A = topicDuration_A.toFixed(0)
                        ///////////////////////
                        module_actual_topic_mins+=  parseInt(roundOffduration_A)
                        }else{
                            roundOffduration_A = 0
                        }
                                      
                        
                        if (item.status === undefined) {
                            j++
                        }
                        if (item.status === "process" || item.status === "incomplete") {
                            k++
                        }
                        topicLoop.push({
                            is_completed_topic : is_completed_topic,
                            completed_topic_mins : parseInt(roundOffduration1),
                            actual_topic_mins : parseInt(roundOffduration_A)
                        })
                    });
                    var pendingweekcount = j + k
                    //////////////////////////////////////////////
                    moduledetailsArr.push({
                        modulename: ele.module_name,
                        no_of_module: totalTopic,
                        week: parseInt(ele.week),
                        selflearning: {
                            no_of_topic: totalTopic,
                            // actualtopicduration: durationmins,
                            actualtopicduration: module_actual_topic_mins,
                            completedtopicduration: module_completed_topic_mins,
                            pendingfortheweek: pendingweekcount,
                            Completedfortheweek: i,
                            selflearningscore: 0,
                            selflearningpercentage : 0,
                            topicLevelData : topicLoop,
                            week: "",
                            weekStatus: "",
                            updatedDocument: false
                        },
                        LPScore: 0,
                        assessmentscore: {
                            scorefield1: 0,
                            scorefield2: 0,
                            scorefield3: 0,
                            scorefield4: 0
                        },
                        // queryQuestion : {
                        //     total_no_of_question :  0,
                        //     question_score : 0,
                        //     question_percentage : 0,
                        //     week : "",
                        //     weekStatus: "",
                        //     updatedDocument : false
                        // },
                    })
                }
                    
                    //                                                          
            }) 

            }else{
                moduledetailsArr = moduledetailsArrDefault
            }
        responseArray.push({
            batchid: params.batchid,
            // Username: element.Username,
            userid: element.userid,
            emailid: element.email,
            courseid: element.courseid,
            batchname: element.batchname,
            batchstartdate: element.batchstartdate,
            batchenddate: element.batchenddate,
            moduledetails: moduledetailsArr,
            finalscore : {
                grade: 0,
                gradepoint: 0,
                rawscore: 0
            },
            GPscore: 0
        })
        }
        
        for (const iterator of responseArray) {
            iterator.moduledetails = _.orderBy(iterator.moduledetails, ['week'], ['asc']);
        }   
        return { success: true, data: responseArray }
    }catch(error){
        console.log("error->", error)
        if(error&&error.code=='ECONNREFUSED'){
            return {success:false,message:'Dataservice not running'}
        }else{
            return {success:false,message:error}
        }
      }
}

let getITCourseSelfLearningReport = async (params, formulaGradingReportData)=>{
    try{
        let matchjson={};
        if (params.userid && params.batchid) {
             matchjson = { "batchid": params.batchid , "user_id": params.userid,"course_id" : params.courseid}
         } else {
             matchjson = { "batchid": params.batchid, "course_id" : params.courseid }
         }
         const gradingReportFormula = formulaGradingReportData.data[0]
         const getITCourseTopicDetailsData = await getITCourseTopicDetails(matchjson)
         const ITCourseSelfLearingArr = []
         if(getITCourseTopicDetailsData.success && getITCourseTopicDetailsData.data.length > 0){            
            getITCourseTopicDetailsData.data.forEach(el=>{
                var topicComplated = durationSpent = sumObtainedScorePercentage = 0
                var topicDetailsArr = []
                el.topicDetails.forEach(tdEl=>{
                    var eachTopicCompleted, eachTopicSpendVal, eachTopicScore, topicScoreInPercentage
                        eachTopicCompleted = eachTopicSpendVal = eachTopicScore = topicScoreInPercentage = 0
                    if(typeof tdEl.status != "undefined" && tdEl.status == 'Passed'){
                        eachTopicCompleted = 0.5
                        topicComplated+=1
                    }
                    var estimatedTimeMins = moment.duration(tdEl.estimated_time).asMinutes()    
                    var sessionTimeMins = 0
                    if(typeof tdEl.session_time != 'undefined'){
                        sessionTimeMins = moment.duration(tdEl.session_time).asMinutes()    
                        eachTopicSpendVal = ((sessionTimeMins/estimatedTimeMins*gradingReportFormula.selfLearning.sessionTimeMean)>gradingReportFormula.selfLearning.sessionTimeMean) ? gradingReportFormula.selfLearning.sessionTimeMean : sessionTimeMins/estimatedTimeMins*gradingReportFormula.selfLearning.sessionTimeMean
                        durationSpent+=sessionTimeMins
                    }else{
                        eachTopicSpendVal = 0
                    }
                    topicScoreInPercentage = (eachTopicCompleted+eachTopicSpendVal)*100
                    sumObtainedScorePercentage += topicScoreInPercentage                    
                    topicDetailsArr.push({
                        topicId: tdEl.id,
                        topicName: tdEl.topic_name,
                        estimatedTimeMins: estimatedTimeMins,
                        sesstionTimeMins: sessionTimeMins,
                        topicSpendVal: eachTopicSpendVal,
                        topicCompletedVal: eachTopicCompleted,
                        topicScore: eachTopicCompleted+eachTopicSpendVal,
                        topicScoreInPercentage: topicScoreInPercentage
                    })
                })
                ITCourseSelfLearingArr.push({
                    userId: el.user_id,
                    batchId: el.batchid,
                    courseId: el.course_id,
                    moduleId: el.module_id,
                    nosOfTopicCompleted: topicComplated,
                    totalNosOfTopics: el.topicDetails.length,
                    durationSpent: durationSpent,
                    score: (((sumObtainedScorePercentage/el.topicDetails.length)*gradingReportFormula.weightage.selfLearning)/100).toFixed(2),
                    sumObtainedScorePercentage: sumObtainedScorePercentage,
                    topicDetails: topicDetailsArr,
                    weightage: gradingReportFormula.weightage.selfLearning
                })
                
            })
            return { success: true, data: ITCourseSelfLearingArr }            
         }else{
            return { success: true, data: [], message: "No Selflearing data found" }
         }
        
    }catch(error){
        console.log("error->", error)
        if(error&&error.code=='ECONNREFUSED'){
            return {success:false,message:'Dataservice not running'}
        }else{
            return {success:false,message:error}
        }
      }
}

let getITCourseTopicDetails = async (matchjson)=>{
    try{
        let matchData = {
            database: 'user',
            model: 'player_topic_dtl',
            docType: 1,
            query: [
                { $match: matchjson},
                { $group:{_id:"$user_id", user_id: { $first: "$user_id"},batchid: { $first: "$batchid"}, course_id: { $first: "$course_id"}, module_id: { $first: "$module_id"}, topicDetails:{$push: "$topic"}}}
               ]
        }
        let matchResponse = await invoke.makeHttpCall("post", "aggregateData", matchData);           
        if(matchResponse.data.length > 0 ){
            return { success: true, data: matchResponse.data }      
        }else{
            return { success: false, message: "No data" }      
        }

    }catch(error){
        error = (error.message) ? error.message : error
        return { success: false, message: error } 
    }
}

let getModuleDetails = async (matchjson)=>{
    try{
        let matchData = {
            database: 'user',
            model: 'player_module_dtl',
            docType: 1,
            query: [
               { $match: matchjson},
               { $project: { module:{"id":1, module_name: 1, status: 1, week: 1}, userId: "$user_id", batchId: "$batchid"}}
               ]
        }      
       //  if (params.courseid){         
       //      matchData.query.splice(2, 0, {$match : {"course_id" : params.courseid}})
       //  }
        let matchResponse = await invoke.makeHttpCall("post", "aggregateData", matchData);           
        if(matchResponse.data.length > 0 ){
            return { success: true, data: matchResponse.data }      
        }else{
            return { success: false, message: "No data" }      
        }
    }catch(error){
        error = (error.message) ? error.message : error
        return { success: false, message: error }      
    }

}

let getTopicDetails = async (matchjson)=>{
    try{
        let matchData = {
            database: 'user',
            model: 'player_topic_dtl',
            docType: 1,
            query: [
               { $match: matchjson},
               { $group:{ _id:{ 'userId': "$user_id", "moduleId": "$module_id"}, "topicCount": {$sum:1}, "topic":{ $push:{ "id":{$toString:"$topic.id"}, estimated_time: "$topic.estimated_time", status: "$topic.status", session_time: "$topic.session_time"}}}},
                { $project:{ userId:"$_id.userId", moduleId: "$_id.moduleId", topic: 1, topicCount: 1, _id:0}}
               ]
        }      
       //  if (params.courseid){         
       //      matchData.query.splice(2, 0, {$match : {"course_id" : params.courseid}})
       //  }
        let matchResponse = await invoke.makeHttpCall("post", "aggregateData", matchData);           
        if(matchResponse.data.length > 0 ){
            return { success: true, data: matchResponse.data }      
        }else{
            return { success: false, message: "No data" }      
        }
    }catch(error){
        error = (error.message) ? error.message : error
        return { success: false, message: error }      
    }

}

let getQueryResolutionReportApiRevamp = async (params, batchDetailsData, moduleDetailsData)=>{
    try{
        let matchjson={};
        if (params.userid && params.batchid) {
             matchjson = { "batchId": params.batchid , "userId": params.userid,"courseId" : params.courseid, isRelevant: "isRelevant"}
         } else {
             matchjson = { "batchId": params.batchid,"courseId" : params.courseid, isRelevant: "isRelevant" }
         }
        let forumData = {
            database: 'course',
            model: 'engineersforum',
            docType: 1,
            query: [
                { $match : matchjson },
                { $project: { courseid: "$courseId", batchid: "$batchId", userid: "$userId"}},
                { $group:{ _id: "$userid", batchid: { $first: "$batchid"}, courseid: { $first: "$courseid"}, total_no_of_question: { $sum: 1}}},
                { $project:{ courseid: 1, batchid: 1, userid: "$_id", "moduledetails.total_no_of_question": "$total_no_of_question", "moduledetails.question_score": {$toInt:'0'}, "moduledetails.question_percentage": { $toInt: '0'}, _id:0}}
  
            ]
        }
        let resultData = await invoke.makeHttpCall("post", "aggregateData", forumData);
        if(resultData.data.length > 0){
            return { success: true, data: resultData.data }
        }else{
            return { success: false, data: [] }
        }

    }catch(error){

    }
}

let getBatchDetailsApiRevamp = async (params) => {
    try { 
        let matchData = {
            database: 'course',
            model: 'batch_details',
            docType: 1,
            query: [
                {"$match":{"batchid": params.batchid}},
                {"$unwind":"$user_details"},
                {"$unwind":"$course_details"},
                {"$project":{
                    "courseid":"$course_details.id",
                    "userid":"$user_details.id",
                    "email":"$user_details.email",
                    "batchname":"$batchname",
                    "batchstartdate":"$batchstartdate",
                    "batchenddate":"$batchenddate",
                    "batchid": "$batchid",
                    "_id": 0,
                    "learnerName": "$user_details.name",
                    "projectLogicV2":1
                }}]
        }      
        //if addNew Course to the batch, it should reflect into grading report
        if (params.courseid){         
            matchData.query.splice(3, 0, {$match : {"course_details.id" : params.courseid}})
        }
        //end
        // if addNew USER to the batch, it should reflect into grading report
        if (params.userid){         
            matchData.query.splice(4, 0, {$match : {"user_details.id" : params.userid}})
        }
        //end
        let matchResponse = await invoke.makeHttpCall("post", "aggregateData", matchData);  
        if(matchResponse.data.length > 0){
            return { success: true, data: matchResponse.data };
        }else{
            return { success: false,message:"No Batch record found." };
        }
    } catch (error) {
        if(error&&error.code=='ECONNREFUSED'){
            return {success:false,message:'Dataservice not running'}
        }else{
            return {success:false,message:error}
        }      
    }
  }
  let getModuleDetailsApiRevamp = async (params) => {
    try { 
        const courseid = params.courseid
        let matchData = {
            database: 'wca',
            model: 'module_details',
            docType: 1,
            query: { courseid: courseid }
        };
        let matchResponse = await invoke.makeHttpCall("post", "readData", matchData);    
        let responsedata  = matchResponse.data
        if (responsedata.length>0){                   
            return { success: true, data: responsedata}; 
        }
        else {
                return { success: false,message:"No course Record found" };
            }
    } catch (error) {
        if(error&&error.code=='ECONNREFUSED'){
            return {success:false,message:'Dataservice not running'}
        }else{
            return {success:false,message:error}
        }      
    }
  }

  let updateAssessmentReportApiRevamp = async (params, formulaData) => {
    try {
        let matchjson={};
        if (params.courseid && params.userid && params.batchid) {
            matchjson = { "users.batchid": params.batchid , "users.courseid": params.courseid , "users.userid": params.userid}
        }else if (params.courseid && params.batchid) {
            matchjson = { "users.batchid": params.batchid , "users.courseid": params.courseid}
        } else {
            matchjson = { "users.batchid": params.batchid }
        }
       let matchData = {
            database: 'user',
            model: 'assessment_info',
            docType: 1,
            query: [
              {
                $match: matchjson
             },              
             {$unwind: "$users" },
                {               
                    $project : 
                    {
                        "courseid" : "$users.courseid",
                        "userid" : "$users.userid",
                        "email" : "$users.email",
                        "totalmark" : "$users.totalmarks",
                        "totalscore"   : "$users.marksobtained",
                        "assessment_type" : "$users.assessment_type",
                        "status" :  "$users.status",
                        "attendanceStatus":"$users.attendanceStatus"              
                   }                 
                }
            ]
        }    
        if (params.courseid && params.userid && params.batchid) {
            matchData.query.splice(2, 0, {$match : matchjson})
        }
        let matchResponse = await invoke.makeHttpCall("post", "aggregateData", matchData);  
        let responsedata  = matchResponse.data               
        let scoreconfig1 = formulaData.data[0].assessment_setting.scoreconfig1 
        let scoreconfig2 = formulaData.data[0].assessment_setting.scoreconfig2
        let scoreconfig3 = formulaData.data[0].assessment_setting.scoreconfig3
        let scoreconfig4 = formulaData.data[0].assessment_setting.scoreconfig4   
        let report = []
        var scorefield1 = 0
        var scoretest1 = 0
        var scoretest2 = 0
        var scorefield2 = 0
        var scoretest3 = 0
        var scorefield3 = 0 
        var test1ObtainedScore = 0
        var test1OutOfScore = 0    
        var test2ObtainedScore = 0 
        var test2OutOfScore = 0  
        var test3ObtainedScore = 0
        var test3OutOfScore = 0
        var preAssessmentObtainedScore = 0
        var preAssessmentOutOfScore = 0
        var assessmentTest1Status;
         
        const getCourseCreditRes = await getCourseCredit(params)      
        responsedata.forEach(element =>{   
            var attendanceStatusTest1 = '';
            var attendanceStatusTest2='';
            var attendanceStatusTest3=''; 
            var preAssessmentAttendanceStatus=''; 
            const checkTestExist = report.some(function(el) {
                return (el.courseid === element.courseid && el.userid === element.userid);
              });
                 if(!checkTestExist){
            const test1 = _.find(responsedata, item => { return item.assessment_type === 'Test1' && item.userid === element.userid &&  item.courseid === element.courseid}); 
            if (test1 && getCourseCreditRes.credit == "3"){
                scoretest1=(test1.totalscore/test1.totalmark)*100;
                scorefield1=Math.round(scoretest1*(scoreconfig1/100)) 
                test1ObtainedScore = test1.totalscore
                test1OutOfScore = test1.totalmark
                if(test1.hasOwnProperty("status")){
                    if(test1.status == "Passed"){
                        assessmentTest1Status = "Completed";
                    }else if (test1.status == "process" || test1.status == "yettostart"){
                        assessmentTest1Status = "Not Completed";
                    }
                }else{
                    assessmentTest1Status = null;
                }
                if(test1.hasOwnProperty("attendanceStatus")){
                    attendanceStatusTest1 = test1.attendanceStatus
                }  
            }else if (test1 && getCourseCreditRes.credit == "2"){
                scoretest1=(test1.totalscore/test1.totalmark)*100;
                scorefield1=Math.round(scoretest1*((scoreconfig1+scoreconfig3)/100)) 
                test1ObtainedScore = test1.totalscore
                test1OutOfScore = test1.totalmark
                if(test1.hasOwnProperty("status")){
                    if(test1.status == "Passed"){
                        assessmentTest1Status = "Completed";
                    }else if (test1.status == "process" || test1.status == "yettostart"){
                        assessmentTest1Status = "Not Completed";
                    }
                }else{
                    assessmentTest1Status = null;
                }
                if(test1.hasOwnProperty("attendanceStatus")){
                    attendanceStatusTest1 = test1.attendanceStatus
                }
            }else{
                scorefield1 = 0
                test1ObtainedScore = 0
                test1OutOfScore = 0
                assessmentTest1Status = null;
            }
            const test2 = _.find(responsedata, item => { return item.assessment_type === 'Test2' && item.userid === element.userid &&  item.courseid === element.courseid });
            if(test2 && getCourseCreditRes.credit == "3"){
                scoretest2=(test2.totalscore/test2.totalmark)*100;
                scorefield2=Math.round(scoretest2*(scoreconfig3/100))  
                test2ObtainedScore = test2.totalscore
                test2OutOfScore = test2.totalmark  
                if(test2.hasOwnProperty("attendanceStatus")){
                    attendanceStatusTest2 = test2.attendanceStatus
                }
            }else{
                scorefield2 = 0
                test2ObtainedScore = 0
                test2OutOfScore = 0
            }
            const test3 = _.find(responsedata, item => { return item.assessment_type === 'Test3' && item.userid === element.userid &&  item.courseid === element.courseid });
            if(test3){
                scoretest3=(test3.totalscore/test3.totalmark)*100;
                scorefield3=Math.round(scoretest3*(scoreconfig4/100)) 
                test3ObtainedScore = test3.totalscore
                test3OutOfScore = test3.totalmark
                if(test3.hasOwnProperty("attendanceStatus")){
                    attendanceStatusTest3 = test3.attendanceStatus
                }
            }else{
                scorefield3 = 0
                test3ObtainedScore = 0
                test3OutOfScore = 0
            }
            const preAssessment = _.find(responsedata, item => { return item.assessment_type === 'Pre-assessment' && item.userid === element.userid &&  item.courseid === element.courseid });
            if(preAssessment){
                preAssessmentObtainedScore = preAssessment.totalscore
                preAssessmentOutOfScore = preAssessment.totalmark
                if(preAssessment.hasOwnProperty("attendanceStatus")){
                    preAssessmentAttendanceStatus = preAssessment.attendanceStatus
                }
            }else{
                preAssessmentObtainedScore = 0
                preAssessmentOutOfScore = 0
            }
            report.push({
              courseid:element.courseid,
              userid :element.userid,
              batchid:params.batchid,
              moduledetails:[{
                assessmentscore : {
                    scorefield1 : scorefield1,    
                    scorefield2 : 0,               
                    scorefield3 : scorefield2,
                    scorefield4 : scorefield3,
                    test1ObtainedScore : test1ObtainedScore,
                    test1OutOfScore : test1OutOfScore,
                    test2ObtainedScore : test2ObtainedScore,
                    test2OutOfScore : test2OutOfScore,
                    test3ObtainedScore : test3ObtainedScore,
                    test3OutOfScore : test3OutOfScore,
                    preAssessmentObtainedScore : preAssessmentObtainedScore,
                    preAssessmentOutOfScore : preAssessmentOutOfScore,
                    assessmentTest1Status : assessmentTest1Status,
                    attendanceStatusTest1 : attendanceStatusTest1,
                    attendanceStatusTest2:  attendanceStatusTest2,
                    attendanceStatusTest3:  attendanceStatusTest3,
                    preAssessmentAttendanceStatus : preAssessmentAttendanceStatus
                }
              }]
           })
        }
         }) 
         return { success: true, data: report }
    } catch (error) {
        if(error&&error.code=='ECONNREFUSED'){
            return {success:false,message:'Dataservice not running'}
        }else{
            return {success:false,message:error}
        }      
    }
  }
    let projectActivityGradingReportApiRevamp = async(params, batchDetailsData, formulaData, moduleDetailsData)=> {
    try{

        let userIds = batchDetailsData.data.map(el=>{
            return el.userid
        })
        
        var postdata = {
            database: 'user',
            model: 'user_uploaded_doc',
            docType: 1,
            query:[
                { $match:{ user_id: { $in: userIds}
                , projectActivity:{ $elemMatch: {batchid: params.batchid}, $elemMatch: { course_id: params.courseid}}    
                //     , projectActivity: { $elemMatch: { course_id: "2t6i0cp1"}}
                }}
                ,{ $unwind: "$projectActivity"}
                ,{ $match: { "projectActivity.batchid": params.batchid, "projectActivity.course_id": params.courseid, "projectActivity.grade_status": "Evaluated"} }
                ,{ $group:{ _id: {user_id:"$user_id", activityId: "$projectActivity.activityId"}, total_mark: { $first: "$projectActivity.total_mark"}, score_mark: { $first: { $toDouble:"$projectActivity.score_mark"}}, batchid: { $first:"$projectActivity.batchid"}, batchid: { $first:"$projectActivity.batchid"}, courseid: { $first: "$projectActivity.course_id"}, module_name: { $first: "$projectActivity.module_id"}}}
                ,{ $project: { user_id: "$_id.user_id", total_mark: 1, score_mark: 1, batchid: 1, courseid: 1, module_name: 1, _id:0 } }
            ]
        }
        let projectData = await invoke.makeHttpCall("post", "aggregateData", postdata);
        if (projectData && projectData.data && projectData.data.length){
            if (formulaData && formulaData.data && formulaData.data.length != 0) {
                let scoreconfig2 = formulaData.data[0].assessment_setting.scoreconfig2
                const projectArr = []
                for (const loopData of projectData.data) {                    
                    
                        let score_mark = loopData.score_mark
                        let total_mark = loopData.total_mark
                        let hundredpercentScore = (parseFloat(score_mark) / total_mark)*100
                        hundredpercentScore = hundredpercentScore * (scoreconfig2/100)
                        hundredpercentScore = hundredpercentScore.toFixed(2)
                        
                        projectArr.push({
                            courseid: loopData.courseid,
                            userid : loopData.user_id,
                            batchid: loopData.batchid,
                            modulename: loopData.module_name,    
                            moduledetails:{
                              assessmentscore : {
                                scorefield2 : hundredpercentScore,
                                ProjectMarksobtained:score_mark,
                                ProjectTotalMarks: total_mark      
                              }
                            }         
                         })                    

                }//forloop end
               return { success: true, data: projectArr }
            }else{
                return { success: false, message: 'No Data!' }
            }
        }else{
            return { success: false, data: [] }
        }
    }catch(error){
        return { success: false, message: error }
    }
}

let gradingCalculationApiRevamp = async(params, formulaData, gradingReportArr)=>{
    try{        
        if (formulaData && formulaData.data && formulaData.data.length != 0) {
            //code for New Calculation
            const getCourseCreditRes = await getCourseCredit(params)
            let configField1=0,configField3=0;
            if (params.selflearning_totalweeks > 0){
                configField1 = parseInt(params.selflearning_totalweeks)
            }else{
                configField1 = formulaData.data[0].config_setting.configField1
            }
            if (params.colloboration_totalweeks > 0){
                configField3 = parseInt(params.colloboration_totalweeks)
            }else{
                configField3 = formulaData.data[0].config_setting.configField1
            }
            let configField2 = formulaData.data[0].config_setting.configField2
            // let configField4 = formulaData.data[0].config_setting.configField4
            let gradeSetting = formulaData.data[0].grade_setting
            // let QA_setting = formulaData.data[0].QA_setting
           
            let responseDataOld = { data: gradingReportArr }
            if (responseDataOld && responseDataOld.data && responseDataOld.data.length != 0) {
                //Group module by Week************************
                let responseData = await groupByWeekApiRevamp(params, responseDataOld.data, formulaData.data)
                if (responseData && responseData.data && responseData.data.length != 0) {
                    //////////////////////
                    var upsertData = []
                    // return {success : true , message : "Score Calculated Successfully!"}
                    // p = 0
                    for (const element of responseData.data){
                        // p++
                        let scorefield1=0,scorefield2=0,scorefield3=0,scorefield4=0,FinalscoreTOTAL=0,FloatLPSscore=0,totalWeekScore=0;
                        // ########## New Course Report Calculation################
                        for (const modulekey of element.moduledetails) {
                            let module_selflearning_percentange =0;
                            modulekey.selflearning.topicLevelData.map(topicKey=>{
                            // =SUM(D9/C9*0.5,IF((E9/B9*0.5)>0.5,0.5,(E9/B9*0.5))) -> Self Learning Score field Logic
                            // =SUM(C9*0.5,IF((D9/B9*0.5)>0.5,0.5,(D9/B9*0.5))---> autaulmins, topic completed, completed Mins
                                let leftRow = (topicKey.is_completed_topic)*0.5
                                let rightRow = 0;
                                if ((topicKey.completed_topic_mins/topicKey.actual_topic_mins*0.5)>0.5){
                                    rightRow = 0.5
                                }
                                else{
                                    rightRow = (topicKey.completed_topic_mins/topicKey.actual_topic_mins*0.5)
                                }
                                if(Number.isNaN(leftRow)){
                                    leftRow = 0
                                }
                                if(Number.isNaN(rightRow)){
                                    rightRow = 0
                                }
                                let selfLearningSum = leftRow + rightRow
                                selfLearningSum = parseFloat(selfLearningSum.toFixed(2)) 
                                module_selflearning_percentange+=selfLearningSum*100
                                // <<<<<<<<<<<<< SelfLearning Score logic end >>>>>>>>>>>>>>>>>>>
                            })
                            // =AVERAGE(E9:E13)  --> self learning Percentage Calculation
                            if(module_selflearning_percentange>0){
                                modulekey.selflearning.selflearningpercentage = parseFloat((module_selflearning_percentange / modulekey.selflearning.no_of_topic).toFixed(0))
                            }
                            if(modulekey.selflearning.selflearningpercentage===undefined || modulekey.selflearning.selflearningpercentage===Infinity){
                                modulekey.selflearning.selflearningpercentage = 0
                            }  
                            // =E14*($B$2/$B$1)  --> Self Learning Score for the week  Calculation
                            if(modulekey.selflearning.selflearningpercentage>0){
                                modulekey.selflearning.selflearningscore = (modulekey.selflearning.selflearningpercentage.toFixed(0)/100)*(configField2/configField1)
                            }
                            if(modulekey.selflearning.selflearningscore===undefined || modulekey.selflearning.selflearningscore === Infinity){
                                modulekey.selflearning.selflearningscore = 0
                            } 
                            // cumlative of selflearning score -> Total Self Learning Score (Cumulative) Calculation Logic                        
                            totalWeekScore+=modulekey.selflearning.selflearningscore
                            modulekey.weekScore = modulekey.selflearning.selflearningscore
                            // <<<<<<<<<<<<< WeekScore Logic end >>>>>>>>>>>>>>>>>>>

                            // <<<<<<<<<<<<<<<<<<<<<<<<<<<<QA Score logic Calculation>>>>>>>>>>>>>>>>>>>>>>>>
                            // let totQuestion = modulekey.queryQuestion.total_no_of_question
                            // let QA_score=0, QA_percentage=0;
                            // if (QA_setting){
                            //     for (const QAElement of QA_setting){
                            //         let splitStr = QAElement.no_of_questions.split('-')
                            //         if (splitStr.length==2 && totQuestion>0){
                            //             if(inRange(totQuestion, parseInt(splitStr[0]), parseInt(splitStr[1])) == true){
                            //                 QA_score += QAElement.score
                            //                 QA_percentage += QAElement.percentage
                            //                 break
                            //             }
                            //         }else{
                            //             break
                            //         }
                            //     }
                            //     modulekey.queryQuestion.question_score = QA_score
                            //     modulekey.queryQuestion.question_percentage = QA_percentage
                            // }
                            // <<<<<<<<<<<<< QuestionScore Logic end >>>>>>>>>>>>>>>>>>>

                            // =J11+K9 -> LPScore Field Calculation Logic   
                            let LPScoreSum = totalWeekScore  //+  modulekey.queryQuestion.question_score 
                            FloatLPSscore = parseFloat(LPScoreSum.toFixed(2))
                            modulekey.LPScore = FloatLPSscore
                            // <<<<<<<<<<<<< LP Score Logic end >>>>>>>>>>>>>>>>>>>
                            // Assessment and project calculation
                            scorefield1+=modulekey.assessmentscore.scorefield1
                            scorefield2+=modulekey.assessmentscore.scorefield2
                            scorefield3+=modulekey.assessmentscore.scorefield3
                            scorefield4+=modulekey.assessmentscore.scorefield4
                        }
                        // Final Score Calculation
                        FinalscoreTOTAL+=FloatLPSscore+scorefield1+scorefield2+scorefield3+scorefield4
                        FinalscoreTOTAL = parseFloat(FinalscoreTOTAL)
                        let graderawScore = parseFloat(FinalscoreTOTAL.toFixed(2))
                        element.finalscore.rawscore = graderawScore
                        element.is_active = true
                        element.course_credit = getCourseCreditRes.credit;
                        element.updated_on = new Date();
                        // gradeSetting Calculation
                        let gradeValue="", gradePoint=0;
                        if (gradeSetting){
                            for (const gradeElement of gradeSetting){
                                let splitStr = gradeElement.rawscore.split('-')
                                if (splitStr.length==2){
                                    if(inRange(graderawScore, parseInt(splitStr[0]), parseInt(splitStr[1])) == true){
                                        gradeValue = gradeElement.grade
                                        gradePoint = gradeElement.gradepoint
                                        break
                                    }else{
                                        if (graderawScore>=0 && graderawScore<1){
                                            let findgrade = _.find(gradeSetting,{"rawscore" : "39-0"})
                                            if(findgrade!=-1){
                                                gradeValue = findgrade.grade
                                                gradePoint = findgrade.gradepoint
                                            }
                                        }
                                    }
                                }
                            }
                            element.finalscore.grade = gradeValue
                            element.finalscore.gradepoint = gradePoint                            
                        }                        
                        upsertData.push(element)

                        // var updatedQuery = {
                        //     database: 'user',
                        //     model: 'grading_report',
                        //     docType: 1,
                        //     options: { upsert: true },
                        //     query: {
                        //         "filter": { batchid: element.batchid, courseid: element.courseid, userid: element.userid },
                        //         "update": element
                        //     }
                        // };     
                        
                        
                        //  let updatedData = await invoke.makeHttpCall("post", "insert", updatedQuery);                        

                    }
                    var matchjson;
                    if (params.userid && params.batchid) {
                        matchjson = { "batchid": params.batchid , "userid": params.userid,"courseid" : params.courseid}
                    } else {
                        matchjson = { "batchid": params.batchid,"courseid" : params.courseid }
                    }

                    var postdata = {
                        database: 'user',
                        model: 'grading_report',
                        docType: 0,
                        query: matchjson
                    };
                     await invoke.makeHttpCall("post", "deleteMany", postdata)

                    const chunkSize = 100;
for (let i = 0; i < upsertData.length; i += chunkSize) {
   var chunk = upsertData.slice(i, i + chunkSize);
    var postdata2 = {
        database: 'user',
        model: 'grading_report',
        docType: 0,
        query: chunk
    };
     await invoke.makeHttpCall("post", "insert", postdata2);
}                     
                    return {success : true , message : "Score Calculated Successfully!"}
                }
                
            }else{
                return {success : true , message : 'No data!'}
            }
        }
    }catch(error){
        console.log("error->", error.message)

        return {success : false , message : error}
    }
    
}

let adminUpdateItCourse = async (params, ITCourseReportArr)=>{
    try{
        var matchjson;
        if (params.userid && params.batchid) {
            matchjson = { "batchId": params.batchid , "userId": params.userid,"courseId" : params.courseid}
        } else {
            matchjson = { "batchId": params.batchid,"courseId" : params.courseid }
        }

        var postdata = {
            database: 'user',
            model: 'ITCourseAssessmentReport',
            docType: 0,
            query: matchjson
        };
        await invoke.makeHttpCall("post", "deleteMany", postdata)

        const chunkSize = 100;
        for (let i = 0; i < ITCourseReportArr.length; i += chunkSize) {
        var chunk = ITCourseReportArr.slice(i, i + chunkSize);
            var postdata2 = {
                database: 'user',
                model: 'ITCourseAssessmentReport',
                docType: 0,
                query: chunk
            };
            await invoke.makeHttpCall("post", "insert", postdata2);
        }
        return {success : true , message : "Score Calculated Successfully!"}
    }catch(error){
        console.log("error->", error.message)
        return {success : false , message : error}
    }
}


let groupByWeekApiRevamp = async(params,gradingData, formulaData)=>{
    try{
        if (gradingData && gradingData.length>0){
            let weekSettingArray = []
            let getweekSettingObj = await getweekSetting(formulaData, weekSettingArray)
            for (const element of gradingData){
                let tempArray = []
                var output = _.groupBy(element.moduledetails,'week')
                let courseArray = _.map(output, (objNew) => {
                    let no_of_topic=0,actualtopicduration=0,completedtopicduration=0,Completedfortheweek=0,selflearningscore=0,selflearningpercentage=0,pendingfortheweek=0,
                    scorefield1=0,scorefield2=0,scorefield3=0,scorefield4=0;
                    let indexList = []
                    let topicLevelData = []
                    let weekwiseTask = ''
                    objNew.map(objNew1 => {
                        const index = objNew.indexOf(objNew1);
                        indexList.push(index)
                        if (objNew1.selflearning.selflearningpercentage==undefined){
                            objNew1.selflearning.selflearningpercentage = 0
                        }
                        if (getweekSettingObj && getweekSettingObj.length>0){
                            let iszeroweek = getweekSettingObj.includes(objNew1.week.toString())
                            if (iszeroweek) {
                                no_of_topic += 0
                                completedtopicduration += 0
                                actualtopicduration += 0
                                Completedfortheweek += 0
                                selflearningscore += 0
                                selflearningpercentage += 0
                            if(getweekSettingObj.indexOf(objNew1.week.toString()) === 0){
                                weekwiseTask = 'Project'
                            }else if(getweekSettingObj.indexOf(objNew1.week.toString()) === 1){
                                weekwiseTask = 'Final Test'
                            }
                            }else{
                                no_of_topic += objNew1.selflearning.no_of_topic
                                completedtopicduration += objNew1.selflearning.completedtopicduration
                                actualtopicduration += objNew1.selflearning.actualtopicduration
                                Completedfortheweek += objNew1.selflearning.Completedfortheweek
                                selflearningscore += objNew1.selflearning.selflearningscore
                                selflearningpercentage += objNew1.selflearning.selflearningpercentage
                                topicLevelData = [...topicLevelData,...objNew1.selflearning.topicLevelData]
                                weekwiseTask = ''
                            }
                        }else{
                            no_of_topic += objNew1.selflearning.no_of_topic
                            completedtopicduration += objNew1.selflearning.completedtopicduration
                            actualtopicduration += objNew1.selflearning.actualtopicduration
                            Completedfortheweek += objNew1.selflearning.Completedfortheweek
                            selflearningscore += objNew1.selflearning.selflearningscore
                            selflearningpercentage += objNew1.selflearning.selflearningpercentage
                            topicLevelData = [...topicLevelData,...objNew1.selflearning.topicLevelData]
                            weekwiseTask = ''
                        }
                        if(index == 0){
                        scorefield1= objNew1.assessmentscore.scorefield1
                        scorefield2= objNew1.assessmentscore.scorefield2
                        scorefield3= objNew1.assessmentscore.scorefield3
                        scorefield4= objNew1.assessmentscore.scorefield4
                        }
                        
                        objNew1.selflearning.no_of_topic = no_of_topic
                        objNew1.selflearning.actualtopicduration = actualtopicduration
                        objNew1.selflearning.completedtopicduration = completedtopicduration
                        objNew1.selflearning.Completedfortheweek = Completedfortheweek
                        objNew1.selflearning.selflearningscore = selflearningscore
                        objNew1.selflearning.selflearningpercentage = selflearningpercentage
                        objNew1.selflearning.weekwiseTask = weekwiseTask
                        objNew1.selflearning.topicLevelData = topicLevelData
                        objNew1.assessmentscore.scorefield1 = scorefield1
                        objNew1.assessmentscore.scorefield2 = scorefield2
                        objNew1.assessmentscore.scorefield3 = scorefield3
                        objNew1.assessmentscore.scorefield4 = scorefield4   
                    })
                    // for(const indexRem of indexList){
                    //     if (indexRem < (indexList.length -1)){
                    //         objNew.splice(indexRem, 1);
                    //     }
                    // }
                })    
                
                _.values(output).map((elementOut, i)=>{
                    var outputLen = elementOut.length                    
                        tempArray.push(elementOut[outputLen-1])
                })
                // Insert score calculation Data to Grading Report Collection
                tempArray[0].assessmentscore.test1ObtainedScore = element.moduledetails[0].assessmentscore.test1ObtainedScore
                tempArray[0].assessmentscore.test2ObtainedScore = element.moduledetails[0].assessmentscore.test2ObtainedScore
                tempArray[0].assessmentscore.test3ObtainedScore = element.moduledetails[0].assessmentscore.test3ObtainedScore
                tempArray[0].assessmentscore.preAssessmentObtainedScore = element.moduledetails[0].assessmentscore.preAssessmentObtainedScore
                tempArray[0].assessmentscore.test1OutOfScore = element.moduledetails[0].assessmentscore.test1OutOfScore
                tempArray[0].assessmentscore.test2OutOfScore = element.moduledetails[0].assessmentscore.test2OutOfScore
                tempArray[0].assessmentscore.test3OutOfScore = element.moduledetails[0].assessmentscore.test3OutOfScore
                tempArray[0].assessmentscore.preAssessmentOutOfScore = element.moduledetails[0].assessmentscore.preAssessmentOutOfScore
                tempArray[0].assessmentscore.attendanceStatusTest1 = element.moduledetails[0].assessmentscore.attendanceStatusTest1
                tempArray[0].assessmentscore.attendanceStatusTest2 = element.moduledetails[0].assessmentscore.attendanceStatusTest2
                tempArray[0].assessmentscore.attendanceStatusTest3 = element.moduledetails[0].assessmentscore.attendanceStatusTest3
                tempArray[0].assessmentscore.preAssessmentAttendanceStatus = element.moduledetails[0].assessmentscore.preAssessmentAttendanceStatus
                element.moduledetails = tempArray
            }
            return {success : true , data : gradingData}
        }
    }catch(error){
        return {success : false , message : error}
    }
}

let getITCourseAttendanceReport = async (params,formula) => {
    try {
        // params.batchid = "964637142078769"
        // params.courseid = "d0492r04"
        // params.userid = ""
        var gradingReportFormula = formula.data[0]
        var attendanceDetails = [];
        var postdata1 = {
            database: 'course',
            model: 'activity_details',
            docType: 1,
            query: [
                {$match:{"batchid":params.batchid,"courseid":params.courseid}},
                {$unwind:"$moduledetails"},{"$unwind":"$moduledetails.topicdetails"},
                {$match:{"moduledetails.topicdetails.attendencedetails":{"$exists":true}}},
                 {$unwind:"$moduledetails.topicdetails.attendencedetails"},
                { $addFields: { "userid": "$moduledetails.topicdetails.attendencedetails.UserId" } },
                {$group:{
                    "_id":"$userid",
                    "course_id":{"$first":"$courseid"},
                     "batch_id":{"$first":"$batchid"},
                        "learners":{"$push":"$moduledetails.topicdetails.attendencedetails"},
                        "attended": { $sum: { $toInt: { $cond: [{ $eq: ["$moduledetails.topicdetails.attendencedetails.Attendence", "Yes"] }, 1, 0] } }},
                        "notAttended": { $sum: { $toInt: { $cond: [{ $eq: ["$moduledetails.topicdetails.attendencedetails.Attendence", "No"] }, 1, 0] }} }
                        }
                },
                {
                $project:{"userId":"$_id","_id":0,"course_id":1,"batch_id":1,"totalSession":{$size:"$learners"},"noOfSessionPresent":"$attended","notAttended":1}
                }
                    ]

        }
        if(typeof params.userid != "undefined" && params.userid != ""){
            postdata1.query.splice(5, 0, {$match:{"moduledetails.topicdetails.attendencedetails.UserId":params.userid}});
        }
        let activityResData = await invoke.makeHttpCall('post', 'aggregateData', postdata1);
        if(activityResData.data && activityResData.data.length){
            activityResData.data.forEach(element => {
                element.obtainedScore = element.score = parseFloat(((gradingReportFormula.weightage.attendance*element.noOfSessionPresent)/element.totalSession)).toFixed(2);
                element.weightage = gradingReportFormula.weightage.attendance
            });
            attendanceDetails = activityResData.data;
            return {success : true, data : attendanceDetails, message: "Fetched attendence details successfully."}
        }else{
            return{success : true, data : [], message: "No data found."}
        }
    } catch (error) {
        return {success : false , message : error};
        
    }
};

let getITCourseAssignmentReport = async (params,formula) => {
try {
    // params.batchid = "964637142078769"
    //     params.courseid = "m8e6bxe9"
    var gradingReportFormula = formula.data[0];
    var assignmentArray=[],filter;
    if(params.hasOwnProperty('userid')){
        filter = {
            "user_id": params.userid,
            "files.batchid": params.batchid
        };
    }else{
        filter = {
            "files.batchid": params.batchid
        };
    }
    let readData = {
        database: 'user',
        model: 'user_uploaded_doc',
        docType: 1,
        query: [ 
            {$match: filter},

            {"$addFields": {
                "files": {
                    "$filter": {
                        "input": "$files",
                        "as": "files",
                        "cond": { "$and": [
                            // {"$eq": ["$$files.grade_status","Evaluated"]},
                            // {"$eq": ["$$files.status","completed"]},
                             {"$eq":["$$files.course_id",params.courseid]},
                            {"$eq": ["$$files.batchid",params.batchid]}
                        ]}
                    }
                }
            }
          },
          {
            "$project": {
                "userId": "$user_id",
                "batchId":{
                    "$arrayElemAt": [
                        "$files.batchid",
                        0
                    ]
                },
                "courseId": {
                    "$arrayElemAt": [
                        "$files.course_id",
                        0
                    ]
                },
                  "files": {
                      "$map": {
                          "input": "$files",
                          "as": "file",
                          "in": {
                              "score_mark": {
                                  "$ifNull": [
                                      "$$file.score_mark",
                                      "0"
                                  ]
                              },
                              "activityId": "$$file.activityId",
                              "total_mark": "$$file.total_mark",
                              "activityname": "$$file.activityname",
                              "grade_status" : "$$file.grade_status"
                          }
                      }
                  }
              }
        }
      ]
      };
      let filesResponse = await invoke.makeHttpCall("post", "aggregateData", readData);
      if(filesResponse && filesResponse.data && filesResponse.data.length){
        
       filesResponse.data.forEach(element => {
        element.files.forEach(file => {
            file.score_mark = file.grade_status == 'Evaluated'?parseInt(file.score_mark) : 0;
            file.eachBarScore = file.score_mark > 0 ? ((gradingReportFormula.weightage.assignment*file.score_mark)/file.total_mark).toFixed(2) : 0;
            
            
          });
          element.eachAssignentCalc = element.files.map(el=>{
            return el.eachBarScore
            // return {obtainedScore : el.score_mark, maxScore: el.total_mark}
          })
          element.eachAssignment = element.files.map(el=>{
            return {obtainedScore : el.score_mark, maxScore: el.total_mark}
          })
        element.totalAssignmentScore = 0
        if(element.files && element.files.length){
            let averageScore = element.eachAssignentCalc.reduce((a, score) =>a + Number(score), 0);
            element.totalAssignmentScore = (averageScore/element.eachAssignentCalc.length).toFixed(2);
        }
        element.weightage = gradingReportFormula.weightage.assignment;
       });

       assignmentArray = filesResponse.data;
       return {success:true, data: assignmentArray, message:"Assignment scores fetched successfully."};

      }else{
        return {success : true, data : [], message : "No data found."};
      }

} catch (error) {
    return {success : false, message : error};
}
};

let getITCourseProjectReport = async (params,formula,projectLogicV2) => {
    try {
    //     params.batchid = "964637142078769"
    //     params.courseid = "m8e6bxe9"
        var gradingReportFormula = formula.data[0]
        var projectArray=[],filter,FinalArray = []
        if(params.hasOwnProperty('userid')){
            filter = {
                "user_id": params.userid,
                "projectActivity.batchid": params.batchid
            };
        }else{
            filter = {
                "projectActivity.batchid": params.batchid
            }; 
        }
        let readData = {
            database: 'user',
            model: 'user_uploaded_doc',
            docType: 1,
            query: [ 
                {"$match":  filter
          },
          {"$addFields": {
            "projectActivity": {
                "$filter": {
                    "input": "$projectActivity",
                    "as": "projectActivity",
                    "cond": { "$and": [
                        !projectLogicV2 ? {"$eq": ["$$projectActivity.grade_status","Evaluated"]} : true,
                        // {"$eq": ["$$projectActivity.grade_status","Evaluated"]},
                        {"$eq":["$$projectActivity.course_id",params.courseid]},
                        {"$eq": ["$$projectActivity.batchid",params.batchid]}
                    ]}
                }
            },
            'projectSummary': {
                '$reduce': {
                  'input': {
                    '$filter': {
                      'input': "$projectActivity",
                      'as': "projectActivity",
                      'cond': {
                        '$and': [
                          { '$eq': ["$$projectActivity.course_id",params.courseid] },
                          { '$eq': ["$$projectActivity.batchid", params.batchid] }
                        ]
                      }
                    }
                  },
                  'initialValue': {
                    'projectTotalCount': 0,
                    'submittedCount': 0,
                    'evaluatedCount': 0
                  },
                  'in': {
                    '$mergeObjects': [
                      "$$value",
                      {
                        'projectTotalCount': { '$add': ["$$value.projectTotalCount", 1] },
                        'submittedCount': {
                          '$cond': [
                            { '$eq': ["$$this.submitAction", "submit"] },
                            { '$add': ["$$value.submittedCount", 1] },
                            "$$value.submittedCount"
                          ]
                        },
                        'evaluatedCount': {
                          '$cond': [
                            { '$eq': ["$$this.grade_status", "Evaluated"] },
                            { '$add': ["$$value.evaluatedCount", 1] },
                            "$$value.evaluatedCount"
                          ]
                        }
                      }
                    ]
                  }
                }
              }
        }
      },
      {
        "$project": {
            "projectActivity.userId": "$user_id",
            "projectActivity.batchId":{
                "$arrayElemAt": [
                    "$projectActivity.batchid",
                    0
                ]
            },
            "projectActivity.courseId": {
                "$arrayElemAt": [
                    "$projectActivity.course_id",
                    0
                ]
            },
            "projectActivity.score_mark": 1,
            "projectActivity.activityId": 1,
            "projectActivity.total_mark": 1,
            "projectActivity.activityname": 1,
            'projectSummary':1
        }
    }
          ]
          }
          let projectResponse = await invoke.makeHttpCall("post", "aggregateData", readData);
          if(projectResponse && projectResponse.data && projectResponse.data.length){
                projectResponse.data.forEach(element => {
                    if(!projectLogicV2){
                        if(element.projectActivity && element.projectActivity.length == 1){
                            element.obtainedScore = parseInt(element.projectActivity[0].score_mark);
                            element.totalScore = parseInt(element.projectActivity[0].
                                total_mark);
                                let getFetchedScore = element.projectActivity[0].score_mark;
                                let getTotalScore = element.projectActivity[0].total_mark;
                                element.projectActivity[0].totalProjectScore = ((gradingReportFormula.weightage.project * parseInt(getFetchedScore))/getTotalScore).toFixed(2);
                                element.projectActivity[0].weightage = gradingReportFormula.weightage.project;
                                element.projectActivity[0].obtainedScore = getFetchedScore;
                                element.projectActivity[0].totalScore = getTotalScore;
                                element.projectActivity[0].multiple = false;
                                FinalArray.push(element.projectActivity[0])
                        }
                        if(element.projectActivity && element.projectActivity.length > 1){
                            params.calculatedTotal = element.projectActivity.reduce((sum, item) => sum + (item.score_mark/item.total_mark), 0);
                            params.totalAverage = params.calculatedTotal/element.projectActivity.length;
                            params.totalProjectScore = (params.totalAverage * gradingReportFormula.weightage.project).toFixed(2);
    
                            element.projectActivity[0].weightage = gradingReportFormula.weightage.project;
                            element.projectActivity[0].obtainedScore = (params.calculatedTotal).toFixed(2);;
                            element.projectActivity[0].totalScore = element.projectActivity.length;
                            element.projectActivity[0].totalProjectScore = params.totalProjectScore;
                            element.projectActivity[0].multiple = true;
                            FinalArray.push(element.projectActivity[0]);
                        }
                    }else{
                        if(element?.projectActivity.length){
                            const { obtainedScore, totalScore } = element.projectActivity.reduce((acc, item) => {
                                acc.obtainedScore += item.score_mark ?? 0;
                                acc.totalScore += item.total_mark ?? 0;
                                return acc;
                              }, { obtainedScore: 0, totalScore: 0 });
                            params.totalAverage = isNaN(obtainedScore/totalScore) ? 0 : (obtainedScore/totalScore);
                            params.totalProjectScore = (params.totalAverage * gradingReportFormula.weightage.project).toFixed(2);
                            element.projectActivity[0].weightage = gradingReportFormula.weightage.project;
                            element.projectActivity[0].obtainedScore = (params.totalAverage).toFixed(2);
                            element.projectActivity[0].totalScore = element.projectActivity.length;
                            element.projectActivity[0].totalProjectScore = params.totalProjectScore;
                            element.projectActivity[0].multiple = true;
                            element.projectActivity[0].projectSummary = element.projectSummary
                            FinalArray.push(element.projectActivity[0]);
                        }else{
                            element.projectActivity = [{
                                projectSummary: element.projectSummary, userId: params.userid,
                                "obtainedScore": 0,
                                "totalScore": 0,
                                "totalProjectScore": 0,
                                "weightage": gradingReportFormula?.weightage?.project,
                                "multiple": false
                            }];
                            FinalArray.push(element.projectActivity[0]);
                        }
                    }
                    
                });
            return {success : true, data : FinalArray, message : "Project score obtained successfully."};
          }else{
            return {success : true, data : [{
                "obtainedScore": 0,
                "totalScore": 100,
                "totalProjectScore": "0",
                "weightage": gradingReportFormula.weightage.project
              }], message : "No data found."}
          }
          
    } catch (error) {
        return {success : false, message : error};
    }
};  

let getITCourseAssessmentReport = async (params, formulaGradingReportData)=>{
    try{
        const gradingReportFormula = formulaGradingReportData.data[0]
        let matchjson={};        
        if (params.courseid && params.userid && params.batchid) {
            matchjson = { "batch_details.batch_id": params.batchid , "course_details.course_id": params.courseid, "users.userid": params.userid, "users.assessment_type": "Test3"}
            // matchjson = { "batch_details.batch_id": "738223907842538", "course_details.course_id": "p61f8t82" }
        }else {
            matchjson = { "batch_details.batch_id": params.batchid , "course_details.course_id": params.courseid, "users.assessment_type": "Test3" }
        }
        // params.userid = "p93hdw"
        // matchjson = { "batch_details.batch_id": "738223907842538", "course_details.course_id": "p61f8t82" }
       let matchData = {
            database: 'user',
            model: 'assessment_info',
            docType: 1,
            query: [
              {
                $match: matchjson
             },              
             {$unwind: "$users" },
                {               
                    $project : 
                    {
                        "userId" : "$users.userid",
                        "courseid" : "$users.courseid",
                        "batchid": "$users.batchid",                        
                        "email" : "$users.email",
                        "totalmarks" : "$users.totalmarks",
                        "marksobtained"   : "$users.marksobtained",
                        "attendanceStatus":"$users.attendanceStatus"  
                        // "assessment_type" : "$users.assessment_type",
                        // "status" :  "$users.status"               
                   }                 
                }
            ]
        }      
        if (params.courseid && params.userid && params.batchid) {
            matchData.query.splice(2, 0, {$match : { "users.userid": params.userid}})
        }
        let matchResponse = await invoke.makeHttpCall("post", "aggregateData", matchData);  
        if(matchResponse.data && matchResponse.data.length > 0){
            matchResponse.data.forEach(el=>{
                el.weightage = gradingReportFormula.weightage.postAssessment
                if(el.marksobtained && el.totalmarks){
                    el.postAssessmentScore = el.marksobtained
                    el.maxScore = el.totalmarks
                    el.score = parseFloat(gradingReportFormula.weightage.postAssessment*el.postAssessmentScore/el.maxScore).toFixed(2)
                    el.postAttendanceStatus =  (el.attendanceStatus) ? el.attendanceStatus : ''
                }else{
                    el.postAssessmentScore = (el.marksobtained) ? el.marksobtained : 0
                    el.maxScore = (el.totalmarks) ? el.totalmarks : 0
                    el.score = 0
                    el.postAttendanceStatus =  (el.attendanceStatus) ? el.attendanceStatus : ''
                }                

            })
            return { success: true, data: matchResponse.data }
        }else{
            return { success: true, data: [], message: "No Assessment data found" }
        }
    }catch(error){
        return {success : false , message : error}
    }
}

let getITCourseMidAssessmentReport = async (params, formulaGradingReportData)=>{
    try{
        const gradingReportFormula = formulaGradingReportData.data[0]
        let matchjson={};        
        if (params.courseid && params.userid && params.batchid) {
            matchjson = { "batch_details.batch_id": params.batchid , "course_details.course_id": params.courseid, "users.userid": params.userid, "users.assessment_type": "Test2"}
        }else {
            matchjson = { "batch_details.batch_id": params.batchid , "course_details.course_id": params.courseid, "users.assessment_type": "Test2" }
        }
       let matchData = {
            database: 'user',
            model: 'assessment_info',
            docType: 1,
            query: [
              {
                $match: matchjson
             },              
             {$unwind: "$users" },
                {               
                    $project : 
                    {
                        "userId" : "$users.userid",
                        "courseid" : "$users.courseid",
                        "batchid": "$users.batchid",                        
                        "email" : "$users.email",
                        "totalmarks" : "$users.totalmarks",
                        "marksobtained"   : "$users.marksobtained",
                        "attendanceStatus":"$users.attendanceStatus"                
                   }                 
                }
            ]
        }      
        if (params.courseid && params.userid && params.batchid) {
            matchData.query.splice(2, 0, {$match : { "users.userid": params.userid}})
        }
        let matchResponse = await invoke.makeHttpCall("post", "aggregateData", matchData);  
        if(matchResponse.data && matchResponse.data.length > 0){
            matchResponse.data.forEach(el=>{
                el.weightage = gradingReportFormula.weightage.midAssessment
                if(el.marksobtained && el.totalmarks){
                    el.midAssessmentScore = el.marksobtained
                    el.maxScore = el.totalmarks
                    el.score = parseFloat(gradingReportFormula.weightage.midAssessment*el.midAssessmentScore/el.maxScore).toFixed(2)
                    el.midAttendanceStatus =  (el.attendanceStatus) ? el.attendanceStatus : ''
                }else{
                    el.midAssessmentScore = (el.marksobtained) ? el.marksobtained : 0
                    el.maxScore = (el.totalmarks) ? el.totalmarks : 0
                    el.score = 0
                    el.midAttendanceStatus =  (el.attendanceStatus) ? el.attendanceStatus : ''
                }                

            })
            return { success: true, data: matchResponse.data }
        }else{
            return { success: true, data: [], message: "No Assessment data found" }
        }
    }catch(error){
        return {success : false , message : error}
    }
}

let getITCourseQuizReport = async (params, formulaGradingReportData)=>{
    try{
        const gradingReportFormula = formulaGradingReportData.data[0]
        let matchjson={};        
        if (params.courseid && params.userid && params.batchid) {
            matchjson = { "batchid": params.batchid , "course_id": params.courseid }
            // matchjson = { "batch_details.batch_id": "738223907842538", "course_details.course_id": "p61f8t82" }
        }else {
            matchjson = { "batchid": params.batchid , "course_id": params.courseid, "email": params.email }
        }
        // matchjson = { "batchid": "710756219260468" , "course_id": "480mb09f" }
       let matchData = {
            database: 'user',
            model: 'surprise_test',
            docType: 1,
            query: [
              {
                $match: matchjson
             },              
             { $group:{_id:"$user", email:{ $first: "$email"},batchId:{ $first: "$batchid"},courseId:{ $first: "$course_id"},score_earned:{ $push: { $multiply: [{$divide: [{$toInt: "$score_earned"},{$toInt: "$max_score"}]}, gradingReportFormula.weightage.quiz]}}}},
             { $addFields: { "score": { $round: [{ $avg: "$score_earned"}, 2] }, weightage: gradingReportFormula.weightage.quiz}}
            ]
        }
        let matchResponse = await invoke.makeHttpCall("post", "aggregateData", matchData);  
        if(matchResponse.data && matchResponse.data.length > 0){            
            return { success: true, data: matchResponse.data }
        }else{
            return { success: true, data: [], message: "No Assessment data found" }
        }
        matchResponse.data
    }catch(error){
        return {success : false , message : error}
    }
}

let upsertItcourseAssessementReport = async (params, ITCourseReportObj)=>{
    try{
        var updatedQuery = {
        database: 'user',
        model: 'ITCourseAssessmentReport',
        docType: 1,
        options: { upsert: true },
        query: {
            "filter": { batchId: params.batchid, courseId: params.courseid, userId: params.userid },
            "update": ITCourseReportObj
        }
    };     
    let updatedData = await invoke.makeHttpCall("post", "insert", updatedQuery);  
    updatedData 
    // if(matchResponse.data && matchResponse.data.length > 0){            
    //     return { success: true, data: matchResponse.data }
    // }else{
    //     return { success: true, data: [], message: "No Assessment data found" }
    // }

    }catch(error){
        error = (error.message) ? error.message : error
        return {success : false , message : error}
    }
}

let assessmentItCoursetData = async (params) => {
    try {
        const agQuery = [
            {
                $match: {
                    "batchId": params.batchId,
                    "courseId": params.courseId
                }
            },
            {
                $project: {
                    nosOfTopicCompleted: "$selfLearning.nosOfTopicCompleted",
                    totalDurationSpent: "$selfLearning.totalDurationSpent",
                    totalNosOfTopics: "$selfLearning.totalNosOfTopics",
                    email: "$email",
                    finalScore: { $toString: "$finalScore" },
                    selfLearningScore: { $toString: "$selfLearning.score" },
                    projectScore: { $toString: "$project.score" },
                    quizScore: { $toString: "$quiz.score" },
                    assignmentScore: { $toString: "$assignment.score" },
                    postAssessmentScore: { $toString: "$postAssessment.score" },
                    postAttendanceStatus: { $toString: "$postAssessment.postAttendanceStatus" },                    
                    liveclassroomScore: { $toString: "$attendance.score" },
                    learnerName: "$learnerName",
                    gradePoint:"$gradePoint",
                    gradeLetter:"$gradeLetter",
                    midAssessmentScore: { $toString: "$midAssessment.score" },
                    midAttendanceStatus: { $toString: "$midAssessment.midAttendanceStatus" }, 
                    assessmentScore: { $toString: "$assessmentScore.score" }, 
                    assessmentWeightage: { $toString: "$assessmentScore.weightage" },
                    projectMarksObtained: { $toString:"$project.obtainedScore"},
                    projectTotalmarks: { $toString:"$project.maxScore"},
                    midMarksObtained: { $toString:"$midAssessment.obtainedScore"},
                    midTotalmarks: { $toString:"$midAssessment.maxScore"},
                    postMarksObtained: { $toString:"$postAssessment.obtainedScore"},
                    postTotalmarks: { $toString:"$postAssessment.maxScore"},
                    preTotalmarks: { $toString: "$preAssessment.maxScore" },
                    preAttendanceStatus: { $toString: "$preAssessment.preAttendanceStatus" }, 
                    preMarksObtained: { $toString:"$preAssessment.obtainedScore"},
                }
            },
            {
                '$addFields': {
                    totalres: { $concat: [{ $toString: "$nosOfTopicCompleted" }, "/", { $toString: "$totalNosOfTopics" }] }
                },

            }
        ]
        if (typeof params.searchKey == "object") {
            if (typeof params.searchKey.learnerName != 'undefined' && params.searchKey.learnerName != '') {
                agQuery[0].$match.learnerName = { $regex: params.searchKey.learnerName, $options: 'i' }
            }
            if (typeof params.searchKey.email != 'undefined' && params.searchKey.email != '') {
                agQuery[0].$match.email = { $regex: params.searchKey.email, $options: 'i' }
            }
        }
        if (params.pagenumber == 'all') {
            agQuery.splice(3, 0, {
                $facet: {
                    totalCount: [
                        {
                            $count: "count"
                        }
                    ],
                    documents: [
                        {
                            $sort: {
                                "_id": -1
                            }
                        }
                    ]
                }
            })
        } else {
            const limit_ = 10
            const skip_ = parseInt(params.pagenumber) * limit_
            agQuery.splice(3, 0, {
                $facet: {
                    totalCount: [{ $count: "count" }
                    ], documents: [
                        { "$sort": { "_id": -1 } },
                        { "$skip": skip_ },
                        { "$limit": limit_ }
                    ]
                }
            })
        }
        const post_data = {
            database: 'user',
            model: 'ITCourseAssessmentReport',
            docType: 1,
            query: agQuery
        };
        const responseData = await invoke.makeHttpCall("post", "aggregateData", post_data);
        if (responseData && responseData.data[0] && responseData.data[0].documents && responseData.data[0].documents.length) {
            var reportData = responseData.data
            var itcourseDtl = responseData.data[0].documents
            itcourseDtl.forEach(ele1 => {
                ele1.postAssessmentScore = (ele1.postAttendanceStatus == 'Absent') ? 'Ab' : ele1.postAssessmentScore
                ele1.midAssessmentScore = (ele1.midAttendanceStatus == 'Absent') ? 'Ab' : ele1.midAssessmentScore
                ele1.preAssessmentScore = (ele1.preAttendanceStatus == 'Absent') ? 'Ab' : ele1.preAssessmentScore
                if (ele1.totalDurationSpent != 0) {
                    ele1.selflearningDuration = MinutestoHours(ele1.totalDurationSpent)
                } else {
                    ele1.selflearningDuration = "00:00:00"
                }
            });
            var responseObj = {
                totalCount: reportData[0].totalCount[0].count,
                documents: reportData[0].documents
            }
            return { success: true, data: responseObj }
        } else {
            return { success: true, data: { totalCount: 0 } }
        }
    } catch (error) {
        return { success: false, message: error }
    }
}

let assessmentCoreEngineeringData = async (params) => {
    try {
        const agQuery = [
            {
                $match: {
                    "batchId": params.batchId,
                    "courseId": params.courseId
                }
            },
            {
                $project: {
                    nosOfTopicCompleted: "$selfLearning.nosOfTopicCompleted",
                    totalDurationSpent: "$selfLearning.totalDurationSpent",
                    totalNosOfTopics: "$selfLearning.totalNosOfTopics",
                    weekElapsed :"$selfLearning.weekElapsed",
                    totalSelflearningWeek:"$selfLearning.totalSelflearningWeek",
                    email: "$email",
                    finalScore: { $toString: "$finalScore" },
                    selfLearningScore: { $toString: "$selfLearning.score" },
                    projectScore: { $toString: "$project.score" },
                    firstAssessmentScore: { $toString: "$firstAssessment.score" },
                    firstAttendanceStatus: { $toString: "$firstAssessment.firstAttendanceStatus" },
                    finalAssessmentScore: { $toString: "$finalAssessment.score" },
                    finalAttendanceStatus: { $toString: "$finalAssessment.finalAttendanceStatus" },                    
                    liveclassroomScore: { $toString: "$attendance.score" },
                    learnerName: "$learnerName",
                    gradePoint:"$gradePoint",
                    gradeLetter:"$gradeLetter",
                    secondAssessmentScore: { $toString: "$secondAssessment.score" },
                    secondAttendanceStatus: { $toString: "$secondAssessment.secondAttendanceStatus" }, 
                    assessmentScore: { $toString: "$assessmentScore.score" }, 
                    assessmentWeightage: { $toString: "$assessmentScore.weightage" },
                    projectMarksObtained: { $toString:"$project.obtainedScore"},
                    projectTotalmarks: { $toString:"$project.maxScore"},
                    firstMarksObtained: { $toString:"$firstAssessment.obtainedScore"},
                    firstTotalmarks: { $toString:"$firstAssessment.maxScore"},
                    secondMarksObtained: { $toString:"$secondAssessment.obtainedScore"},
                    secondTotalmarks: { $toString:"$secondAssessment.maxScore"},
                    finalMarksObtained: { $toString:"$finalAssessment.obtainedScore"},
                    finalTotalmarks: { $toString:"$finalAssessment.maxScore"},
                    preTotalmarks: { $toString: "$preAssessment.maxScore" },
                    preMarksObtained: { $toString:"$preAssessment.obtainedScore"},
                    preAttendanceStatus: { $toString: "$preAssessment.preAttendanceStatus" }, 
                }
            },
            {
                '$addFields': {
                    totalres: { $concat: [{ $toString: "$nosOfTopicCompleted" }, "/", { $toString: "$totalNosOfTopics" }] }
                },

            }
        ]
        if (typeof params.searchKey == "object") {
            if (typeof params.searchKey.learnerName != 'undefined' && params.searchKey.learnerName != '') {
                agQuery[0].$match.learnerName = { $regex: params.searchKey.learnerName, $options: 'i' }
            }
            if (typeof params.searchKey.email != 'undefined' && params.searchKey.email != '') {
                agQuery[0].$match.email = { $regex: params.searchKey.email, $options: 'i' }
            }
        }
        if (params.pagenumber == 'all') {
            agQuery.splice(3, 0, {
                $facet: {
                    totalCount: [
                        {
                            $count: "count"
                        }
                    ],
                    documents: [
                        {
                            $sort: {
                                "_id": -1
                            }
                        }
                    ]
                }
            })
        } else {
            const limit_ = 10
            const skip_ = parseInt(params.pagenumber) * limit_
            agQuery.splice(3, 0, {
                $facet: {
                    totalCount: [{ $count: "count" }
                    ], documents: [
                        { "$sort": { "_id": -1 } },
                        { "$skip": skip_ },
                        { "$limit": limit_ }
                    ]
                }
            })
        }
        const post_data = {
            database: 'user',
            model: 'coreEngineeringGradingReport',
            docType: 1,
            query: agQuery
        };
        const responseData = await invoke.makeHttpCall("post", "aggregateData", post_data);
        if (responseData && responseData.data[0] && responseData.data[0].documents && responseData.data[0].documents.length) {
            var reportData = responseData.data
            var coreEngineeringDtl = responseData.data[0].documents
            coreEngineeringDtl.forEach(ele1 => {
                ele1.preAssessmentScore = (ele1.preAttendanceStatus == 'Absent') ? 'Ab' : ele1.preAssessmentScore
                ele1.firstAssessmentScore = (ele1.firstAttendanceStatus == 'Absent') ? 'Ab' : ele1.firstAssessmentScore
                ele1.secondAssessmentScore = (ele1.secondAttendanceStatus == 'Absent') ? 'Ab' : ele1.secondAssessmentScore
                ele1.finalAssessmentScore = (ele1.finalAttendanceStatus == 'Absent') ? 'Ab' : ele1.finalAssessmentScore
                if (ele1.totalDurationSpent != 0) {
                    ele1.selflearningDuration = MinutestoHours(ele1.totalDurationSpent)
                } else {
                    ele1.selflearningDuration = "00:00:00"
                }
            });
            var responseObj = {
                totalCount: reportData[0].totalCount[0].count,
                documents: reportData[0].documents
            }
            return { success: true, data: responseObj }
        } else {
            return { success: true, data: { totalCount: 0 } }
        }
    } catch (error) {
        return { success: false, message: error }
    }
}

let getCeProjectReport = async (params,formula,projectLogicV2) => {
    try {
        var gradingReportFormula = formula.data[0]
        var projectArray=[],filter,FinalArray = []
        if(params.hasOwnProperty('userid')){
            filter = {
                "user_id": params.userid,
                "projectActivity.batchid": params.batchid
            };
        }else{
            filter = {
                "projectActivity.batchid": params.batchid
            }; 
        }
        let readData = {
            database: 'user',
            model: 'user_uploaded_doc',
            docType: 1,
            query: [ 
                {"$match":  filter
          },
          {"$addFields": {
            "projectActivity": {
                "$filter": {
                    "input": "$projectActivity",
                    "as": "projectActivity",
                    "cond": { "$and": [
                        !projectLogicV2 ? {"$eq": ["$$projectActivity.grade_status","Evaluated"]} : true,
                        {"$eq":["$$projectActivity.course_id",params.courseid]},
                        {"$eq": ["$$projectActivity.batchid",params.batchid]}
                    ]}
                }
            },
            'projectSummary': {
                  '$reduce': {
                      'input': {
                          '$filter': {
                              'input': "$projectActivity",
                              'as': "projectActivity",
                              'cond': {
                                  '$and': [
                                      { '$eq': ["$$projectActivity.course_id",params.courseid] },
                                      { '$eq': ["$$projectActivity.batchid", params.batchid] }
                                  ]
                              }
                          }
                      },
                      'initialValue': {
                          'projectTotalCount': 0,
                          'submittedCount': 0,
                          'evaluatedCount': 0
                      },
                      'in': {
                          '$mergeObjects': [
                              "$$value",
                              {
                                  'projectTotalCount': { '$add': ["$$value.projectTotalCount", 1] },
                                  'submittedCount': {
                                      '$cond': [
                                          { '$eq': ["$$this.submitAction", "submit"] },
                                          { '$add': ["$$value.submittedCount", 1] },
                                          "$$value.submittedCount"
                                      ]
                                  },
                                  'evaluatedCount': {
                                      '$cond': [
                                          { '$eq': ["$$this.grade_status", "Evaluated"] },
                                          { '$add': ["$$value.evaluatedCount", 1] },
                                          "$$value.evaluatedCount"
                                      ]
                                  }
                              }
                          ]
                      }
                  }
              }  
        }
      },
      {
        "$project": {
            "projectActivity.userId": "$user_id",
            "projectActivity.batchId":{
                "$arrayElemAt": [
                    "$projectActivity.batchid",
                    0
                ]
            },
            "projectActivity.courseId": {
                "$arrayElemAt": [
                    "$projectActivity.course_id",
                    0
                ]
            },
            "projectActivity.score_mark": 1,
            "projectActivity.activityId": 1,
            "projectActivity.total_mark": 1,
            "projectActivity.activityname": 1,
            "projectSummary":1
        }
    }
          ]
          }
          let projectResponse = await invoke.makeHttpCall("post", "aggregateData", readData);
          if(projectResponse && projectResponse.data && projectResponse.data.length){
                projectResponse.data.forEach(element => {
                    if(!projectLogicV2){
                        if(element.projectActivity && element.projectActivity.length == 1){
                            element.obtainedScore = parseInt(element.projectActivity[0].score_mark);
                            element.totalScore = parseInt(element.projectActivity[0].
                                total_mark);
                                let getFetchedScore = element.projectActivity[0].score_mark;
                                let getTotalScore = element.projectActivity[0].total_mark;
                                element.projectActivity[0].totalProjectScore = ((gradingReportFormula.weightage.project * parseInt(getFetchedScore))/getTotalScore).toFixed(2);
                                element.projectActivity[0].weightage = gradingReportFormula.weightage.project;
                                element.projectActivity[0].obtainedScore = getFetchedScore;
                                element.projectActivity[0].totalScore = getTotalScore;
                                element.projectActivity[0].multiple = false;
                                FinalArray.push(element.projectActivity[0]);
                        }
                        if(element.projectActivity && element.projectActivity.length > 1){
                            params.calculatedTotal = element.projectActivity.reduce((sum, item) => sum + (item.score_mark/item.total_mark), 0);
                            params.totalAverage = params.calculatedTotal/element.projectActivity.length;
                            params.totalProjectScore = (params.totalAverage * gradingReportFormula.weightage.project).toFixed(2);
    
                            element.projectActivity[0].weightage = gradingReportFormula.weightage.project;
                            element.projectActivity[0].obtainedScore = (params.calculatedTotal).toFixed(2);;
                            element.projectActivity[0].totalScore = element.projectActivity.length;
                            element.projectActivity[0].totalProjectScore = params.totalProjectScore;
                            element.projectActivity[0].multiple = true;
                            FinalArray.push(element.projectActivity[0]);
                        }
                    }else{
                        if(element?.projectActivity.length){
                            const { obtainedScore, totalScore } = element.projectActivity.reduce((acc, item) => {
                                acc.obtainedScore += item.score_mark ?? 0;
                                acc.totalScore += item.total_mark ?? 0;
                                return acc;
                              }, { obtainedScore: 0, totalScore: 0 });
                            params.totalAverage = isNaN(obtainedScore/totalScore) ? 0 : (obtainedScore/totalScore);
                                               
                            params.totalProjectScore = (params.totalAverage * gradingReportFormula.weightage.project).toFixed(2);
                            element.projectActivity[0].weightage = gradingReportFormula.weightage.project;
                            element.projectActivity[0].obtainedScore = (params.totalAverage).toFixed(2);
                            element.projectActivity[0].totalScore = element.projectActivity.length;
                            element.projectActivity[0].totalProjectScore = params.totalProjectScore;
                            element.projectActivity[0].projectSummary = element.projectSummary
                            element.projectActivity[0].multiple = true;
                            FinalArray.push(element.projectActivity[0]);
                        }else{
                            element.projectActivity = [{
                                projectSummary: element.projectSummary, userId: params.userid,
                                "obtainedScore": 0,
                                "totalScore": 0,
                                "totalProjectScore": 0,
                                "weightage": gradingReportFormula?.weightage?.project,
                                "multiple": false
                            }];
                            FinalArray.push(element.projectActivity[0]);
                        }
                    }                    
                });
            return {success : true, data : FinalArray, message : "Project score obtained successfully."};
          }else{
            return {success : true, data : [{
                "obtainedScore": 0,
                "totalScore": 100,
                "totalProjectScore": "0",
                "weightage": gradingReportFormula.weightage.project
              }], message : "No data found."}
          }
          
    } catch (error) {
        return {success : false, message : error};
    }
};  
let getCeSelfLearningReport = async (params, formulaGradingReportData)=>{
    try{
        let matchjson={};
        if (params.userid && params.batchid) {
             matchjson = { "batchid": params.batchid , "user_id": params.userid,"course_id" : params.courseid}
         } else {
             matchjson = { "batchid": params.batchid, "course_id" : params.courseid }
         }
         const gradingReportFormula = formulaGradingReportData.data[0]
         const selfLearningWeeks = []
            gradingReportFormula.weekSetting.forEach(el=>{
            if(el.weekType == 'selfLearning') { selfLearningWeeks.push(el.week.toString()) }
            })
         let [ getCoreEngineeringTopicDetailsData, getModuleIdByWeekWiseData ] = await Promise.all([getITCourseTopicDetails(matchjson), getModuleIdByWeekWise(matchjson, selfLearningWeeks)])
        //  const getCoreEngineeringTopicDetailsData = await getITCourseTopicDetails(matchjson)
        
         const coreEngineeringSelfLearingArr = []
         if((getCoreEngineeringTopicDetailsData.success && getCoreEngineeringTopicDetailsData.data.length > 0) && (getModuleIdByWeekWiseData.success && getModuleIdByWeekWiseData.data.length > 0)){            
            getCoreEngineeringTopicDetailsData.data.forEach(el=>{
                var topicComplated = durationSpent = sumObtainedScorePercentage = 0
                var topicDetailsArr = []
                var userWeekWiseModIds = getModuleIdByWeekWiseData.data.find(weekEl=>(weekEl.userId == el.user_id))                
                let selfLearningWeekly = []
                el.topicDetails.forEach(tdEl=>{
                    var eachTopicCompleted, eachTopicSpendVal, eachTopicScore, topicScoreInPercentage
                        eachTopicCompleted = eachTopicSpendVal = eachTopicScore = topicScoreInPercentage = 0
                    if(typeof tdEl.status != "undefined" && tdEl.status == 'Passed'){
                        eachTopicCompleted = 0.5
                        topicComplated+=1
                    }
                    var estimatedTimeMins = moment.duration(tdEl.estimated_time).asMinutes()    
                    var sessionTimeMins = 0
                    if(typeof tdEl.session_time != 'undefined'){
                        sessionTimeMins = moment.duration(tdEl.session_time).asMinutes()    
                        eachTopicSpendVal = ((sessionTimeMins/estimatedTimeMins*gradingReportFormula.selfLearning.sessionTimeMean)>gradingReportFormula.selfLearning.sessionTimeMean) ? gradingReportFormula.selfLearning.sessionTimeMean : sessionTimeMins/estimatedTimeMins*gradingReportFormula.selfLearning.sessionTimeMean
                        durationSpent+=sessionTimeMins
                    }else{
                        eachTopicSpendVal = 0
                    }
                    topicScoreInPercentage = (eachTopicCompleted+eachTopicSpendVal)*100
                    sumObtainedScorePercentage += topicScoreInPercentage
                    var findWeek = userWeekWiseModIds.module.find(uWkEl=>{
                        if(uWkEl.id == tdEl.parent.toString()){
                            return uWkEl
                        }
                      })    
                    if (typeof findWeek != 'undefined') {
                        selfLearningWeekly.push({
                            week: findWeek.week,
                            topicScoreInPercentage: topicScoreInPercentage
                        })
                    }
                    // topicDetailsArr.push({
                    //     topicId: tdEl.id,
                    //     topicName: tdEl.topic_name,
                    //     estimatedTimeMins: estimatedTimeMins,
                    //     sesstionTimeMins: sessionTimeMins,
                    //     topicSpendVal: eachTopicSpendVal,
                    //     topicCompletedVal: eachTopicCompleted,
                    //     topicScore: eachTopicCompleted+eachTopicSpendVal,
                    //     moduleId: tdEl.parent.toString(),
                    //     topicScoreInPercentage: topicScoreInPercentage,
                    //     week: findWeek.week
                    // })
                })
                // Group by week code Start
                let groupByWeek = selfLearningWeekly.reduce((result, obj) => {
                    const key = obj.week;

                    if (!result[key]) {
                        result[key] = [];
                    }

                    result[key].push(obj);

                    return result;
                }, {});
                // Group by week code End
                // Weekly score calculation Start
                var selfLearningWeekWiseScore = []
                let score = 0
                selfLearningWeeks.forEach(gl => {
                    let sum = groupByWeek[gl].reduce((total, obj) => total + obj.topicScoreInPercentage, 0);
                    let avg = ((sum / groupByWeek[gl].length) * (gradingReportFormula.weightage.selfLearning / selfLearningWeeks.length) / 100).toFixed(2)
                    score += parseFloat(avg)
                    selfLearningWeekWiseScore.push({
                        week: gl,
                        score: avg
                    })
                })
// Weekly score calculation End
                
                coreEngineeringSelfLearingArr.push({
                    userId: el.user_id,
                    batchId: el.batchid,
                    courseId: el.course_id,
                    moduleId: el.module_id,
                    nosOfTopicCompleted: topicComplated,
                    totalNosOfTopics: el.topicDetails.length,
                    durationSpent: durationSpent,
                    score: score.toFixed(2),
                    weekWiseScore: selfLearningWeekWiseScore,
                    sumObtainedScorePercentage: sumObtainedScorePercentage,
                    weightage: gradingReportFormula.weightage.selfLearning
                })
                
            })
            return { success: true, data: coreEngineeringSelfLearingArr }            
         }else{
            return { success: true, data: [], message: "No Selflearing data found" }
         }
        
    }catch(error){
        console.log("error->", error)
        if(error&&error.code=='ECONNREFUSED'){
            return {success:false,message:'Dataservice not running'}
        }else{
            return {success:false,message:error}
        }
      }
}
let getCeFirstAssessmentReport = async (params, formulaGradingReportData)=>{
    try{
        const gradingReportFormula = formulaGradingReportData.data[0]
        let matchjson={};        
        if (params.courseid && params.userid && params.batchid) {
            matchjson = { "batch_details.batch_id": params.batchid , "course_details.course_id": params.courseid, "users.userid": params.userid, "users.assessment_type": "Test1"}
            // matchjson = { "batch_details.batch_id": "738223907842538", "course_details.course_id": "p61f8t82" }
        }else {
            matchjson = { "batch_details.batch_id": params.batchid , "course_details.course_id": params.courseid, "users.assessment_type": "Test1" }
        }
        // params.userid = "p93hdw"
        // matchjson = { "batch_details.batch_id": "738223907842538", "course_details.course_id": "p61f8t82" }
       let matchData = {
            database: 'user',
            model: 'assessment_info',
            docType: 1,
            query: [
              {
                $match: matchjson
             },              
             {$unwind: "$users" },
                {               
                    $project : 
                    {
                        "userId" : "$users.userid",
                        "courseid" : "$users.courseid",
                        "batchid": "$users.batchid",                        
                        "email" : "$users.email",
                        "totalmarks" : "$users.totalmarks",
                        "marksobtained"   : "$users.marksobtained",
                        "attendanceStatus":"$users.attendanceStatus"              
                   }                 
                }
            ]
        }      
        if (params.courseid && params.userid && params.batchid) {
            matchData.query.splice(2, 0, {$match : { "users.userid": params.userid}})
        }
        let matchResponse = await invoke.makeHttpCall("post", "aggregateData", matchData);  
        if(matchResponse.data && matchResponse.data.length > 0){
            matchResponse.data.forEach(el=>{
                el.weightage = gradingReportFormula.weightage.firstAssessment
                if(el.marksobtained && el.totalmarks){
                    el.firstAssessmentScore = el.marksobtained
                    el.maxScore = el.totalmarks
                    el.score = parseFloat(gradingReportFormula.weightage.firstAssessment*el.firstAssessmentScore/el.maxScore).toFixed(2)
                    el.firstAttendanceStatus =  (el.attendanceStatus) ? el.attendanceStatus : ''
                }else{
                    el.firstAssessmentScore = (el.marksobtained) ? el.marksobtained : 0
                    el.maxScore = (el.totalmarks) ? el.totalmarks : 0
                    el.score = 0
                    el.firstAttendanceStatus =  (el.attendanceStatus) ? el.attendanceStatus : ''
                }                

            })
            return { success: true, data: matchResponse.data }
        }else{
            return { success: true, data: [], message: "No Assessment data found" }
        }
    }catch(error){
        return {success : false , message : error}
    }
}
let getCeSecondAssessmentReport = async (params, formulaGradingReportData)=>{
    try{
        const gradingReportFormula = formulaGradingReportData.data[0]
        let matchjson={};        
        if (params.courseid && params.userid && params.batchid) {
            matchjson = { "batch_details.batch_id": params.batchid , "course_details.course_id": params.courseid, "users.userid": params.userid, "users.assessment_type": "Test2"}
        }else {
            matchjson = { "batch_details.batch_id": params.batchid , "course_details.course_id": params.courseid, "users.assessment_type": "Test2" }
        }
       let matchData = {
            database: 'user',
            model: 'assessment_info',
            docType: 1,
            query: [
              {
                $match:{ "batch_details.batch_id": params.batchid , "course_details.course_id": params.courseid, "users.assessment_type": "Test2" }
             },              
             {$unwind: "$users" },
                {               
                    $project : 
                    {
                        "userId" : "$users.userid",
                        "courseid" : "$users.courseid",
                        "batchid": "$users.batchid",                        
                        "email" : "$users.email",
                        "totalmarks" : "$users.totalmarks",
                        "marksobtained"   : "$users.marksobtained",
                        "attendanceStatus":"$users.attendanceStatus"                
                   }                 
                }
            ]
        }      
        if (params.courseid && params.userid && params.batchid) {
            matchData.query.splice(2, 0, {$match : { "users.userid": params.userid}})
        }
        let matchResponse = await invoke.makeHttpCall("post", "aggregateData", matchData);  
        if(matchResponse.data && matchResponse.data.length > 0){
            matchResponse.data.forEach(el=>{
                el.weightage = gradingReportFormula.weightage.secondAssessment
                if(el.marksobtained && el.totalmarks){
                    el.secondAssessmentScore = el.marksobtained
                    el.maxScore = el.totalmarks
                    el.score = parseFloat(gradingReportFormula.weightage.secondAssessment*el.secondAssessmentScore/el.maxScore).toFixed(2)
                    el.secondAttendanceStatus =  (el.attendanceStatus) ? el.attendanceStatus : ''
                }else{
                    el.secondAssessmentScore = (el.marksobtained) ? el.marksobtained : 0
                    el.maxScore = (el.totalmarks) ? el.totalmarks : 0
                    el.score = 0
                    el.secondAttendanceStatus =  (el.attendanceStatus) ? el.attendanceStatus : ''
                }                

            })
            return { success: true, data: matchResponse.data }
        }else{
            return { success: true, data: [], message: "No Assessment data found" }
        }
    }catch(error){
        return {success : false , message : error}
    } 
}
let getCeFinalAssessmentReport = async (params, formulaGradingReportData)=>{
    try{
        const gradingReportFormula = formulaGradingReportData.data[0]
        let matchjson={};        
        if (params.courseid && params.userid && params.batchid) {
            matchjson = { "batch_details.batch_id": params.batchid , "course_details.course_id": params.courseid, "users.userid": params.userid, "users.assessment_type": "Test3"}
            // matchjson = { "batch_details.batch_id": "738223907842538", "course_details.course_id": "p61f8t82" }
        }else {
            matchjson = { "batch_details.batch_id": params.batchid , "course_details.course_id": params.courseid, "users.assessment_type": "Test3" }
        }
        // params.userid = "p93hdw"
        // matchjson = { "batch_details.batch_id": "738223907842538", "course_details.course_id": "p61f8t82" }
       let matchData = {
            database: 'user',
            model: 'assessment_info',
            docType: 1,
            query: [
              {
                $match: matchjson
             },              
             {$unwind: "$users" },
                {               
                    $project : 
                    {
                        "userId" : "$users.userid",
                        "courseid" : "$users.courseid",
                        "batchid": "$users.batchid",                        
                        "email" : "$users.email",
                        "totalmarks" : "$users.totalmarks",
                        "marksobtained"   : "$users.marksobtained",
                        "attendanceStatus":"$users.attendanceStatus"                 
                   }                 
                }
            ]
        }      
        if (params.courseid && params.userid && params.batchid) {
            matchData.query.splice(2, 0, {$match : { "users.userid": params.userid}})
        }
        let matchResponse = await invoke.makeHttpCall("post", "aggregateData", matchData);  
        if(matchResponse.data && matchResponse.data.length > 0){
            matchResponse.data.forEach(el=>{
                el.weightage = gradingReportFormula.weightage.finalAssessment
                if(el.marksobtained && el.totalmarks){
                    el.finalAssessmentScore = el.marksobtained
                    el.maxScore = el.totalmarks
                    el.score = parseFloat(gradingReportFormula.weightage.finalAssessment*el.finalAssessmentScore/el.maxScore).toFixed(2)
                    el.finalAttendanceStatus =  (el.attendanceStatus) ? el.attendanceStatus : ''
                }else{
                    el.finalAssessmentScore = (el.marksobtained) ? el.marksobtained : 0
                    el.maxScore = (el.totalmarks) ? el.totalmarks : 0
                    el.score = 0
                    el.finalAttendanceStatus =  (el.attendanceStatus) ? el.attendanceStatus : ''
                }                

            })
            return { success: true, data: matchResponse.data }
        }else{
            return { success: true, data: [], message: "No Assessment data found" }
        }
    }catch(error){
        return {success : false , message : error}
    }
}
let upsertCoreEngineeringReport = async (params, coreEngReportObj)=>{
    try{
        var updatedQuery = {
        database: 'user',
        model: 'coreEngineeringGradingReport',
        docType: 1,
        options: { upsert: true },
        query: {
            "filter": { batchId: params.batchid, courseId: params.courseid, userId: params.userid },
            "update": coreEngReportObj
        }
    };     
    let updatedData = await invoke.makeHttpCall("post", "insert", updatedQuery);  
    updatedData 
    // if(matchResponse.data && matchResponse.data.length > 0){            
    //     return { success: true, data: matchResponse.data }
    // }else{
    //     return { success: true, data: [], message: "No Assessment data found" }
    // }

    }catch(error){
        error = (error.message) ? error.message : error
        return {success : false , message : error}
    }
}
let adminUpdateCoreEngineering = async (params, coreEngReportArr)=>{
    try{
        var matchjson;
        if (params.userid && params.batchid) {
            matchjson = { "batchId": params.batchid , "userId": params.userid,"courseId" : params.courseid}
        } else {
            matchjson = { "batchId": params.batchid,"courseId" : params.courseid }
        }

        var postdata = {
            database: 'user',
            model: 'coreEngineeringGradingReport',
            docType: 0,
            query: matchjson
        };
        await invoke.makeHttpCall("post", "deleteMany", postdata)

        const chunkSize = 100;
        for (let i = 0; i < coreEngReportArr.length; i += chunkSize) {
        var chunk = coreEngReportArr.slice(i, i + chunkSize);
            var postdata2 = {
                database: 'user',
                model: 'coreEngineeringGradingReport',
                docType: 0,
                query: chunk
            };
            await invoke.makeHttpCall("post", "insert", postdata2);
        }
        return {success : true , message : "Score Calculated Successfully!"}
    }catch(error){
        console.log("error->", error.message)
        return {success : false , message : error}
    }
}

let getWeekElapsed = async (batchStartDate, gradingReportFormula)=>{
    try{
    const selflearningWeekArr = gradingReportFormula.weekSetting.filter(el=>el.weekType == 'selfLearning')
    let weekElapsed = 0 
    currentDate = moment().tz("Asia/Kolkata").format('YYYY-MM-DD')
    batchStartDate = moment(batchStartDate).tz("Asia/Kolkata").format('YYYY-MM-DD')    
    if(batchStartDate <= currentDate){
        currentDate = moment(currentDate)
        batchStartDate = moment(batchStartDate)
        diffWeeks = currentDate.diff(batchStartDate, 'weeks')
    }else{
        diffWeeks = 0
    }
    if(diffWeeks > gradingReportFormula.weekSetting.length){
        weekElapsed = selflearningWeekArr.length
    }else if(diffWeeks > 0 && diffWeeks <= gradingReportFormula.weekSetting.length){
        for(let i=0; i<diffWeeks; i++){
            if(gradingReportFormula.weekSetting[i].weekType == "selfLearning"){
                weekElapsed+=1
            }
        }
    }
    return {
        success: true,
        data: {
            weekElapsed: weekElapsed,
            totalSelflearningWeek: selflearningWeekArr.length
        }        
    }
    }catch(error){
        console.log("error->", error)
        error = (error.message) ? error.message : error
        return { success: false, message: error}
    }
}

let getModuleIdByWeekWise = async (matchjson, selfLearningWeeks) => {
    try {
        let matchData = {
            database: 'user',
            model: 'player_module_dtl',
            docType: 1,
            query: [
                { $match: matchjson },
                { $unwind: "$module" },
                { $match: { "module.week": { $in: selfLearningWeeks }}},
                { $group: { _id: { userId: "$user_id" }, module: { $push: "$module" } } },
                { $project:{ module:{week: 1, id:1}, userId: "$_id.userId", _id:0}}
            ]
        }
        let matchResponse = await invoke.makeHttpCall("post", "aggregateData", matchData);
        if (matchResponse.data.length > 0) {
            return { success: true, data: matchResponse.data }
        } else {
            return { success: false, message: "No data" }
        }

    } catch (error) {
        error = (error.message) ? error.message : error
        return { success: false, message: error }
    }
}

let getSspreAssessmentReport = async (params )=>{
    try{
        let matchjson={};        
        if (params.courseid && params.userid && params.batchid) {
            matchjson = { "batch_details.batch_id": params.batchid , "course_details.course_id": params.courseid, "users.userid": params.userid, "users.assessment_type": "Pre-assessment"}
        }else {
            matchjson = { "batch_details.batch_id": params.batchid , "course_details.course_id": params.courseid, "users.assessment_type": "Pre-assessment" }
        }
       let matchData = {
            database: 'user',
            model: 'assessment_info',
            docType: 1,
            query: [
              {
                $match: matchjson
             },              
             {$unwind: "$users" },
                {               
                    $project : 
                    {
                        "userId" : "$users.userid",
                        "courseid" : "$users.courseid",
                        "batchid": "$users.batchid",                        
                        "email" : "$users.email",
                        "totalmarks" : "$users.totalmarks",
                        "marksobtained"   : "$users.marksobtained",
                        "attendanceStatus":"$users.attendanceStatus"              
                   }                 
                }
            ]
        }      
        if (params.courseid && params.userid && params.batchid) {
            matchData.query.splice(2, 0, {$match : { "users.userid": params.userid}})
        }
        let matchResponse = await invoke.makeHttpCall("post", "aggregateData", matchData);  
        if(matchResponse.data && matchResponse.data.length > 0){
            matchResponse.data.forEach(el=>{
                if(el.marksobtained && el.totalmarks){
                    el.preAssessmentScore = el.marksobtained
                    el.maxScore = el.totalmarks
                    el.preAttendanceStatus =  (el.attendanceStatus) ? el.attendanceStatus : ''
                }else{
                    el.preAssessmentScore = (el.marksobtained) ? el.marksobtained : 0
                    el.maxScore = (el.totalmarks) ? el.totalmarks : 0
                    el.score = 0
                    el.preAttendanceStatus =  (el.attendanceStatus) ? el.attendanceStatus : ''
                }                
            })
            return { success: true, data: matchResponse.data }
        }else{
            return { success: true, data: [], message: "No Assessment data found" }
        }
    }catch(error){
        return {success : false , message : error}
    }
}
let getSsMidAssessmentReport = async (params, formulaGradingReportData)=>{
    try{
        const gradingReportFormula = formulaGradingReportData.data[0]
        let matchjson={};        
        if (params.courseid && params.userid && params.batchid) {
            matchjson = { "batch_details.batch_id": params.batchid , "course_details.course_id": params.courseid, "users.userid": params.userid, "users.assessment_type": "Test2"}
        }else {
            matchjson = { "batch_details.batch_id": params.batchid , "course_details.course_id": params.courseid, "users.assessment_type": "Test2" }
        }
       let matchData = {
            database: 'user',
            model: 'assessment_info',
            docType: 1,
            query: [
              {
                $match: matchjson
             },              
             {$unwind: "$users" },
                {               
                    $project : 
                    {
                        "userId" : "$users.userid",
                        "courseid" : "$users.courseid",
                        "batchid": "$users.batchid",                        
                        "email" : "$users.email",
                        "totalmarks" : "$users.totalmarks",
                        "marksobtained"   : "$users.marksobtained",
                        "attendanceStatus":"$users.attendanceStatus"                
                   }                 
                }
            ]
        }      
        if (params.courseid && params.userid && params.batchid) {
            matchData.query.splice(2, 0, {$match : { "users.userid": params.userid}})
        }
        let matchResponse = await invoke.makeHttpCall("post", "aggregateData", matchData);  
        if(matchResponse.data && matchResponse.data.length > 0){
            matchResponse.data.forEach(el=>{
                el.weightage = gradingReportFormula.weightage.midAssessment
                if(el.marksobtained && el.totalmarks){
                    el.midAssessmentScore = el.marksobtained
                    el.maxScore = el.totalmarks
                    el.score = parseFloat(gradingReportFormula.weightage.midAssessment*el.midAssessmentScore/el.maxScore).toFixed(2)
                    el.midAttendanceStatus =  (el.attendanceStatus) ? el.attendanceStatus : ''
                }else{
                    el.midAssessmentScore = (el.marksobtained) ? el.marksobtained : 0
                    el.maxScore = (el.totalmarks) ? el.totalmarks : 0
                    el.score = 0
                    el.midAttendanceStatus =  (el.attendanceStatus) ? el.attendanceStatus : ''
                }                

            })
            return { success: true, data: matchResponse.data }
        }else{
            return { success: true, data: [], message: "No Assessment data found" }
        }
    }catch(error){
        return {success : false , message : error}
    } 
}
let getSsFinalAssessmentReport = async (params, formulaGradingReportData)=>{
    try{
        const gradingReportFormula = formulaGradingReportData.data[0]
        let matchjson={};        
        if (params.courseid && params.userid && params.batchid) {
            matchjson = { "batch_details.batch_id": params.batchid , "course_details.course_id": params.courseid, "users.userid": params.userid, "users.assessment_type": "Test3"}
        }else {
            matchjson = { "batch_details.batch_id": params.batchid , "course_details.course_id": params.courseid, "users.assessment_type": "Test3" }
        }
        
       let matchData = {
            database: 'user',
            model: 'assessment_info',
            docType: 1,
            query: [
              {
                $match: matchjson
             },              
             {$unwind: "$users" },
                {               
                    $project : 
                    {
                        "userId" : "$users.userid",
                        "courseid" : "$users.courseid",
                        "batchid": "$users.batchid",                        
                        "email" : "$users.email",
                        "totalmarks" : "$users.totalmarks",
                        "marksobtained"   : "$users.marksobtained",
                        "attendanceStatus":"$users.attendanceStatus"                 
                   }                 
                }
            ]
        }      
        if (params.courseid && params.userid && params.batchid) {
            matchData.query.splice(2, 0, {$match : { "users.userid": params.userid}})
        }
        let matchResponse = await invoke.makeHttpCall("post", "aggregateData", matchData);  
        if(matchResponse.data && matchResponse.data.length > 0){
            matchResponse.data.forEach(el=>{
                el.weightage = gradingReportFormula.weightage.finalAssessment
                if(el.marksobtained && el.totalmarks){
                    el.finalAssessmentScore = el.marksobtained
                    el.maxScore = el.totalmarks
                    el.score = parseFloat(gradingReportFormula.weightage.finalAssessment*el.finalAssessmentScore/el.maxScore).toFixed(2)
                    el.finalAttendanceStatus =  (el.attendanceStatus) ? el.attendanceStatus : ''
                }else{
                    el.finalAssessmentScore = (el.marksobtained) ? el.marksobtained : 0
                    el.maxScore = (el.totalmarks) ? el.totalmarks : 0
                    el.score = 0
                    el.finalAttendanceStatus =  (el.attendanceStatus) ? el.attendanceStatus : ''
                }                

            })
            return { success: true, data: matchResponse.data }
        }else{
            return { success: true, data: [], message: "No Assessment data found" }
        }
    }catch(error){
        return {success : false , message : error}
    }
}
let ITCoreEngpreAssessmentReport = async (params )=>{
    try{
        let matchjson={};        
        if (params.courseid && params.userid && params.batchid) {
            matchjson = { "batch_details.batch_id": params.batchid , "course_details.course_id": params.courseid, "users.userid": params.userid, "users.assessment_type": "Pre-assessment"}
        }else {
            matchjson = { "batch_details.batch_id": params.batchid , "course_details.course_id": params.courseid, "users.assessment_type": "Pre-assessment" }
        }
       let matchData = {
            database: 'user',
            model: 'assessment_info',
            docType: 1,
            query: [
              {
                $match: matchjson
             },              
             {$unwind: "$users" },
                {               
                    $project : 
                    {
                        "userId" : "$users.userid",
                        "courseid" : "$users.courseid",
                        "batchid": "$users.batchid",                        
                        "email" : "$users.email",
                        "totalmarks" : "$users.totalmarks",
                        "marksobtained"   : "$users.marksobtained",
                        "attendanceStatus":"$users.attendanceStatus"              
                   }                 
                }
            ]
        }      
        if (params.courseid && params.userid && params.batchid) {
            matchData.query.splice(2, 0, {$match : { "users.userid": params.userid}})
        }
        let matchResponse = await invoke.makeHttpCall("post", "aggregateData", matchData);  
        if(matchResponse.data && matchResponse.data.length > 0){
            matchResponse.data.forEach(el=>{
                if(el.marksobtained && el.totalmarks){
                    el.preAssessmentScore = el.marksobtained
                    el.maxScore = el.totalmarks
                    el.preAttendanceStatus =  (el.attendanceStatus) ? el.attendanceStatus : ''
                }else{
                    el.preAssessmentScore = (el.marksobtained) ? el.marksobtained : 0
                    el.maxScore = (el.totalmarks) ? el.totalmarks : 0
                    el.score = 0
                    el.preAttendanceStatus =  (el.attendanceStatus) ? el.attendanceStatus : ''
                }                
            })
            return { success: true, data: matchResponse.data }
        }else{
            return { success: true, data: [], message: "No Assessment data found" }
        }
    }catch(error){
        return {success : false , message : error}
    }
}

let upsertSoftSkillsReport = async (params, softSkillsReportObj)=>{
    try{
        var updatedQuery = {
        database: 'user',
        model: 'softSkillsAssessmentReport',
        docType: 1,
        options: { upsert: true },
        query: {
            "filter": { batchId: params.batchid, courseId: params.courseid, userId: params.userid },
            "update": softSkillsReportObj
        }
    };     
    let updatedData = await invoke.makeHttpCall("post", "insert", updatedQuery);  
    updatedData 

    }catch(error){
        error = (error.message) ? error.message : error
        return {success : false , message : error}
    }
}
let adminUpdateSoftSkills = async (params, softSkillsReportArr)=>{
    try{
        var matchjson;
        if (params.userid && params.batchid) {
            matchjson = { "batchId": params.batchid , "userId": params.userid,"courseId" : params.courseid}
        } else {
            matchjson = { "batchId": params.batchid,"courseId" : params.courseid }
        }

        var postdata = {
            database: 'user',
            model: 'softSkillsAssessmentReport',
            docType: 0,
            query: matchjson
        };
        await invoke.makeHttpCall("post", "deleteMany", postdata)

        const chunkSize = 100;
        for (let i = 0; i < softSkillsReportArr.length; i += chunkSize) {
        var chunk = softSkillsReportArr.slice(i, i + chunkSize);
            var postdata2 = {
                database: 'user',
                model: 'softSkillsAssessmentReport',
                docType: 0,
                query: chunk
            };
            await invoke.makeHttpCall("post", "insert", postdata2);
        }
        return {success : true , message : "Score Calculated Successfully!"}
    }catch(error){
        error = (error.message) ? error.message : error
        return {success : false , message : error}
    }
}

let assessmentSoftSkillsData = async (params) => {
    try {
        const agQuery = [
            {
                $match: {
                    "batchId": params.batchId,
                    "courseId": params.courseId
                }
            },
            {
                $project: {
                    email: "$email",
                    finalScore: { $toString: "$finalScore" },
                    preAttendanceStatus: { $toString: "$preAssessment.preAttendanceStatus" },
                    midAssessmentScore: { $toString: "$midAssessment.score" },
                    midAttendanceStatus: { $toString: "$midAssessment.midAttendanceStatus" }, 
                    finalAssessmentScore: { $toString: "$finalAssessment.score" },
                    finalAttendanceStatus: { $toString: "$finalAssessment.finalAttendanceStatus" },                    
                    learnerName: "$learnerName",
                    gradePoint: {"$toString":"$gradePoint"},
                    gradeLetter:"$gradeLetter",
                    assessmentScore: { $toString: "$assessmentScore.score" }, 
                    assessmentWeightage: { $toString: "$assessmentScore.weightage" },
                    preMarksObtained: { $toString:"$preAssessment.obtainedScore"},
                    preTotalmarks: { $toString:"$preAssessment.maxScore"},
                    midMarksObtained: { $toString:"$midAssessment.obtainedScore"},
                    midTotalmarks: { $toString:"$midAssessment.maxScore"},
                    finalMarksObtained: { $toString:"$finalAssessment.obtainedScore"},
                    finalTotalmarks: { $toString:"$finalAssessment.maxScore"}
                }
            }
        ]

        if (params.searchvalue) {
            var replace_single_quotes = params.searchvalue.replace(/'/g, '"');
            var searchstring = parseJson(replace_single_quotes);
            if (searchstring.length > 0) {
                var filterdata = _.assign.apply(_, searchstring)
                if (typeof filterdata === "object") {
                    const firstQuery = {};
                    if (filterdata.learnerName !== undefined && filterdata.learnerName !== '') {
                        firstQuery.learnerName = { $regex: filterdata.learnerName, $options: 'i' }
                    }
                    if (filterdata.email !== undefined && filterdata.email !== '') {
                        firstQuery.email = { $regex: filterdata.email, $options: 'i' }
                    }
                    if (Object.keys(firstQuery).length > 0) {
                        agQuery.unshift({ $match: firstQuery });
                    }
                    const matchQuery = {};
                    if (typeof filterdata.preMarksObtained !== "undefined" && filterdata.preMarksObtained !== "") {
                        matchQuery.preMarksObtained = { $regex: filterdata.preMarksObtained };
                    }
                    if (typeof filterdata.midMarksObtained !== "undefined" && filterdata.midMarksObtained !== "") {
                        matchQuery.midMarksObtained = { $regex: filterdata.midMarksObtained };
                    }
                    if (typeof filterdata.finalScore !== "undefined" && filterdata.finalScore !== "") {
                        matchQuery.finalScore = { $regex: filterdata.finalScore };
                    }
                    if (typeof filterdata.finalMarksObtained !== "undefined" && filterdata.finalMarksObtained !== "") {
                        matchQuery.finalMarksObtained = { $regex: filterdata.finalMarksObtained };
                    }
                    if (typeof filterdata.gradePoint !== "undefined" && filterdata.gradePoint !== "") {
                        matchQuery.gradePoint = { $regex: filterdata.gradePoint };
                    }
                    if (typeof filterdata.gradeLetter !== "undefined" && filterdata.gradeLetter !== "") {
                        matchQuery.gradeLetter = { $regex: filterdata.gradeLetter, $options: 'i' };
                    }
                    if (Object.keys(matchQuery).length > 0) {
                        agQuery.push({ $match: matchQuery });
                    }
                }
            }
        }
        if (params.pagenumber == 'all') {
            agQuery.splice(3, 0, {
                $facet: {
                    totalCount: [
                        {
                            $count: "count"
                        }
                    ],
                    documents: [
                        {
                            $sort: {
                                "_id": -1
                            }
                        }
                    ]
                }
            })
        } else {
            const limit_ = 10
            const skip_ = parseInt(params.pagenumber) * limit_
            agQuery.splice(3, 0, {
                $facet: {
                    totalCount: [{ $count: "count" }
                    ], documents: [
                        { "$sort": { "_id": -1 } },
                        { "$skip": skip_ },
                        { "$limit": limit_ }
                    ]
                }
            })
        }
        const post_data = {
            database: 'user',
            model: 'softSkillsAssessmentReport',
            docType: 1,
            query: agQuery
        };
        const responseData = await invoke.makeHttpCall("post", "aggregateData", post_data);
        if (responseData && responseData.data[0] && responseData.data[0].documents && responseData.data[0].documents.length) {
            var reportData = responseData.data
            var softSkillsDtl = responseData.data[0].documents
            softSkillsDtl.forEach(ele1 => {
                ele1.preAssessmentScore = (ele1.preAttendanceStatus == 'Absent') ? 'Ab' : ele1.preAssessmentScore
                ele1.midAssessmentScore = (ele1.midAttendanceStatus == 'Absent') ? 'Ab' : ele1.midAssessmentScore
                ele1.finalAssessmentScore = (ele1.finalAttendanceStatus == 'Absent') ? 'Ab' : ele1.finalAssessmentScore
            });
            var responseObj = {
                totalCount: reportData[0].totalCount[0].count,
                documents: reportData[0].documents
            }
            return { success: true, message: "All Record", data: responseObj }
        } else {
            return { success: false, message:"No Data Found", data: { totalCount: 0 } }
        }
    } catch (error) {
        return { success: false, message: error }
    }
}
let gradeScoreNdPointDetails = async (batchStartDate) => {
    try {
        const getbatchDate = new Date(batchStartDate);
        const ugcGradeDate = process.env.ugcGradeDate;
        const getUgcGradeDate = new Date(ugcGradeDate.split('.').reverse().join('-'));
        if (getbatchDate >= getUgcGradeDate) {
            var gradeScoreNdPoint = [
                {
                    "score": "91-100",
                    "point": 10,
                    "letter": "O"
                },
                {
                    "score": "81-90",
                    "point": 9,
                    "letter": "A+"
                },
                {
                    "score": "71-80",
                    "point": 8,
                    "letter": "A"
                },
                {
                    "score": "61-70",
                    "point": 7,
                    "letter": "B+"
                },
                {
                    "score": "51-60",
                    "point": 6,
                    "letter": "B"
                },
                {
                    "score": "40-50",
                    "point": 5,
                    "letter": "C"
                },
                {
                    "score": "39-0",
                    "point": 0,
                    "letter": "F"
                }  
            ]
        } else {
            var gradeScoreNdPoint = [
                {
                    "score": "91-100",
                    "point": 10,
                    "letter": "A+"
                },
                {
                    "score": "81-90",
                    "point": 9,
                    "letter": "A"
                },
                {
                    "score": "71-80",
                    "point": 8,
                    "letter": "B"
                },
                {
                    "score": "61-70",
                    "point": 7,
                    "letter": "C"
                },
                {
                    "score": "51-60",
                    "point": 6,
                    "letter": "D"
                },
                {
                    "score": "40-50",
                    "point": 5,
                    "letter": "E"
                },
                {
                    "score": "39-0",
                    "point": 0,
                    "letter": "F"
                }
            ]
        }
        return gradeScoreNdPoint
    } catch (error) {
        return { success: false, message: error }
    }
}
let getchannelPartnerSelfLearningReport = async (params, formulaGradingReportData)=>{
    try{
        let matchjson={};
        if (params.userid && params.batchid) {
             matchjson = { "batchid": params.batchid , "user_id": params.userid,"course_id" : params.courseid}
         } else {
             matchjson = { "batchid": params.batchid, "course_id" : params.courseid }
         }
         const gradingReportFormula = formulaGradingReportData.data[0]
         const getChannelpartnerTopicDetails = await getITCourseTopicDetails(matchjson)
         const channelPartnerSelfLearingArr = []
         if(getChannelpartnerTopicDetails.success && getChannelpartnerTopicDetails.data.length > 0){            
            getChannelpartnerTopicDetails.data.forEach(el=>{
                var topicComplated = durationSpent = sumObtainedScorePercentage = 0
                var topicDetailsArr = []
                el.topicDetails.forEach(tdEl=>{
                    var eachTopicCompleted, eachTopicSpendVal, eachTopicScore, topicScoreInPercentage
                        eachTopicCompleted = eachTopicSpendVal = eachTopicScore = topicScoreInPercentage = 0
                    if(typeof tdEl.status != "undefined" && tdEl.status == 'Passed'){
                        eachTopicCompleted = 0.5
                        topicComplated+=1
                    }
                    var estimatedTimeMins = moment.duration(tdEl.estimated_time).asMinutes()    
                    var sessionTimeMins = 0
                    if(typeof tdEl.session_time != 'undefined'){
                        sessionTimeMins = moment.duration(tdEl.session_time).asMinutes()    
                        eachTopicSpendVal = ((sessionTimeMins/estimatedTimeMins*gradingReportFormula.selfLearning.sessionTimeMean)>gradingReportFormula.selfLearning.sessionTimeMean) ? gradingReportFormula.selfLearning.sessionTimeMean : sessionTimeMins/estimatedTimeMins*gradingReportFormula.selfLearning.sessionTimeMean
                        durationSpent+=sessionTimeMins
                    }else{
                        eachTopicSpendVal = 0
                    }
                    topicScoreInPercentage = (eachTopicCompleted+eachTopicSpendVal)*100
                    sumObtainedScorePercentage += topicScoreInPercentage                    
                    topicDetailsArr.push({
                        topicId: tdEl.id,
                        topicName: tdEl.topic_name,
                        estimatedTimeMins: estimatedTimeMins,
                        sesstionTimeMins: sessionTimeMins,
                        topicSpendVal: eachTopicSpendVal,
                        topicCompletedVal: eachTopicCompleted,
                        topicScore: eachTopicCompleted+eachTopicSpendVal,
                        topicScoreInPercentage: topicScoreInPercentage
                    })
                })
                channelPartnerSelfLearingArr.push({
                    userId: el.user_id,
                    batchId: el.batchid,
                    courseId: el.course_id,
                    moduleId: el.module_id,
                    nosOfTopicCompleted: topicComplated,
                    totalNosOfTopics: el.topicDetails.length,
                    durationSpent: durationSpent,
                    score: (((sumObtainedScorePercentage/el.topicDetails.length)*gradingReportFormula.weightage.selfLearning)/100).toFixed(2),
                    sumObtainedScorePercentage: sumObtainedScorePercentage,
                    topicDetails: topicDetailsArr,
                    weightage: gradingReportFormula.weightage.selfLearning
                })
                
            })
            return { success: true, data: channelPartnerSelfLearingArr }            
         }else{
            return { success: true, data: [], message: "No Selflearing data found" }
         }
        
    }catch(error){
        console.log("error->", error)
        if(error&&error.code=='ECONNREFUSED'){
            return {success:false,message:'Dataservice not running'}
        }else{
            return {success:false,message:error}
        }
      }
}
let overallChannelPartnerData = async (params) => {
    try {
        const agQuery = [
            {
                $match: {
                    "batchId": params.batchId,
                    "courseId": params.courseId
                }
            },
            {
                $project: {
                    email: "$email",
                    finalScore: { $toString: "$finalScore" },
                    project:"$project",
                    learnerName: "$learnerName",
                    gradePoint:"$gradePoint",
                    gradeLetter:"$gradeLetter",
                    assessment: "$assessment",
                    selfLearningScore: { $toString: "$selfLearning.score" },
                    nosOfTopicCompleted: "$selfLearning.nosOfTopicCompleted",
                    totalDurationSpent: "$selfLearning.totalDurationSpent",
                    totalNosOfTopics: "$selfLearning.totalNosOfTopics",
                }
            },
            {
                '$addFields': {
                    totalres: { $concat: [{ $toString: "$nosOfTopicCompleted" }, "/", { $toString: "$totalNosOfTopics" }] }
                }
            }
        ]
        if (typeof params.searchKey == "object") {
            if (typeof params.searchKey.learnerName != 'undefined' && params.searchKey.learnerName != '') {
                agQuery[0].$match.learnerName = { $regex: params.searchKey.learnerName, $options: 'i' }
            }
            if (typeof params.searchKey.email != 'undefined' && params.searchKey.email != '') {
                agQuery[0].$match.email = { $regex: params.searchKey.email, $options: 'i' }
            }
        }
        if (params.pagenumber == 'all') {
            agQuery.splice(3, 0, {
                $facet: {
                    totalCount: [
                        {
                            $count: "count"
                        }
                    ],
                    documents: [
                        {
                            $sort: {
                                "_id": -1
                            }
                        }
                    ]
                }
            })
        } else {
            const limit_ = 10
            const skip_ = parseInt(params.pagenumber) * limit_
            agQuery.splice(3, 0, {
                $facet: {
                    totalCount: [{ $count: "count" }
                    ], documents: [
                        { "$sort": { "_id": -1 } },
                        { "$skip": skip_ },
                        { "$limit": limit_ }
                    ]
                }
            })
        }
        const post_data = {
            database: 'user',
            model: 'channelPartnerGradingReport',
            docType: 1,
            query: agQuery
        };
        const responseData = await invoke.makeHttpCall("post", "aggregateData", post_data);
        if (responseData && responseData.data[0] && responseData.data[0].documents && responseData.data[0].documents.length) {
            var reportData = responseData.data
            var channelPartnerDtl = responseData.data[0].documents
            channelPartnerDtl.forEach(ele1 => {
                if (ele1.totalDurationSpent != 0) {
                    ele1.selflearningDuration = MinutestoHours(ele1.totalDurationSpent)
                } else {
                    ele1.selflearningDuration = "00:00:00"
                }
            });
            var responseObj = {
                totalCount: reportData[0].totalCount[0].count,
                documents: reportData[0].documents
            }
            return { success: true, data: responseObj }
        } else {
            return { success: true, data: { totalCount: 0 } }
        }
    } catch (error) {
        return { success: false, message: error }
    }
}
let getChannelPartnerProjectReport = async (params,userIds,formula,projectLogicV2) => {
    try {
        var gradingReportFormula = formula.data[0]
        var projectArray=[],filter,FinalArray = []
        if(params.hasOwnProperty('userid')){
            filter = {
                "user_id": params.userid,
                "projectActivity.batchid": params.batchid
            };
        }else{
            filter = {
                "user_id":{$in:userIds},
                "projectActivity.batchid": params.batchid
            }; 
        }
        let readData = {
            database: 'user',
            model: 'user_uploaded_doc',
            docType: 1,
            query: [ 
                {
                    "$match": filter
                },
                {
                    "$unwind": "$projectActivity"
                },
               {
                    "$match": {
                        "projectActivity.grade_status": "Evaluated",
                        "projectActivity.course_id": params.courseid,
                        "projectActivity.batchid": params.batchid
                    }
                },
                {
                    "$group": {
                        "_id": "$user_id",
                        "projectActivity": {
                            "$push": {
                                "userId": "$user_id",
                                "batchId": "$projectActivity.batchid",
                                "courseId": "$projectActivity.course_id",
                                "score_mark": "$projectActivity.score_mark",
                                "activityId": "$projectActivity.activityId",
                                "total_mark": "$projectActivity.total_mark",
                                "activityname": "$projectActivity.activityname"
                            }
                        },
                        "projectSummary": {"$first":"$projectSummary"}
                    }
                }
            ]
          }
          if(projectLogicV2){
            readData.query.splice (1, readData.query.length - 1,
                {
                  '$addFields': {
                    'projectSummary': {
                      '$reduce': {
                        'input': {
                          '$filter': {
                            'input': '$projectActivity', 
                            'as': 'projectActivity', 
                            'cond': {
                              '$and': [
                                { '$eq': ['$$projectActivity.course_id', params.courseid]},
                                {'$eq': ['$$projectActivity.batchid',params.batchid] }
                              ]
                            }
                          }
                        }, 
                        'initialValue': {
                          'projectTotalCount': 0, 
                          'submittedCount': 0, 
                          'evaluatedCount': 0
                        }, 
                        'in': {
                          '$mergeObjects': [
                            '$$value', {
                              'projectTotalCount': { '$add': [ '$$value.projectTotalCount', 1 ]}, 
                              'submittedCount': {
                                '$cond': [
                                  {'$eq': ['$$this.submitAction', 'submit']},
                                  {'$add': [ '$$value.submittedCount', 1]},
                                   '$$value.submittedCount'
                                ]
                              }, 
                              'evaluatedCount': {
                                '$cond': [
                                    {'$eq': ['$$this.grade_status', 'Evaluated']},
                                    {'$add': ['$$value.evaluatedCount', 1 ]},
                                     '$$value.evaluatedCount'
                                ]
                              }
                            }
                          ]
                        }
                      }
                    }, 
                    'projectActivity': {
                      '$filter': {
                        'input': '$projectActivity', 
                        'as': 'projectActivity', 
                        'cond': {
                          '$and': [
                            {'$eq': ['$$projectActivity.course_id', params.courseid]},
                            {'$eq': [ '$$projectActivity.batchid',params.batchid]
                            }
                          ]
                        }
                      }
                    }
                  }
                }, {
                  '$project': {
                    'projectActivity.userId': '$user_id', 
                    'projectActivity.batchId': { '$arrayElemAt': [ '$projectActivity.batchid', 0]}, 
                    'projectActivity.courseId': {'$arrayElemAt': [ '$projectActivity.course_id', 0]}, 
                    'projectActivity.score_mark': 1, 
                    'projectActivity.activityId': 1, 
                    'projectActivity.total_mark': 1, 
                    'projectActivity.activityname': 1, 
                    'projectSummary': 1
                  }
                }
            )
          }
          let projectResponse = await invoke.makeHttpCall("post", "aggregateData", readData);
          let projectDetails = []
          if(projectResponse && projectResponse.data && projectResponse.data.length>0){
            projectResponse.data.forEach(el1=>{    
                if(el1.projectActivity.length > 0){
                    var userProjectObj = {
                        userId : !projectLogicV2 ? el1._id : filter.user_id,
                        eachProject:[]
                    }
                    var getProjectScore1 = 0
                    var getProjectScore2 = 0
                    if(typeof el1.projectActivity[0] != 'undefined'){
                        getProjectScore1 = parseInt(el1.projectActivity[0].score_mark)/el1.projectActivity[0].total_mark;
                        userProjectObj.eachProject.push({
                                "obtainedScore": el1.projectActivity[0].score_mark,
                                "maxScore": el1.projectActivity[0].total_mark,
                                "name": el1.projectActivity[0].activityname   
                        })
                    }
                    if(typeof el1.projectActivity[1] != 'undefined'){
                        getProjectScore2 = parseInt(el1.projectActivity[1].score_mark)/el1.projectActivity[1].total_mark;
                        userProjectObj.eachProject.push({
                            "obtainedScore": el1.projectActivity[1].score_mark,
                            "maxScore": el1.projectActivity[1].total_mark,
                            "name": el1.projectActivity[1].activityname
                        })
                    }
                    if (!projectLogicV2) {
                        userProjectObj.score = ((getProjectScore1 + getProjectScore2) / 2) * gradingReportFormula.weightage.project
                        userProjectObj.score = parseFloat(userProjectObj.score).toFixed(2)
                        userProjectObj.weightage = gradingReportFormula.weightage.project
                        projectDetails.push(userProjectObj)
                    } else {
                        let obtainedScore = ((el1.projectActivity[0].score_mark ?? 0) + (el1.projectActivity[1].score_mark ?? 0)) ?? 0
                        let totalScore = (el1.projectActivity[0].total_mark + el1.projectActivity[1].total_mark) ?? 0
                        userProjectObj.score = isNaN(obtainedScore / totalScore) ? 0 : (obtainedScore / totalScore) * gradingReportFormula.weightage.project
                        userProjectObj.score = parseFloat(userProjectObj.score).toFixed(2)
                        userProjectObj.weightage = gradingReportFormula.weightage.project
                        userProjectObj.projectSummary = el1.projectSummary
                        projectDetails.push(userProjectObj)
                    }
                }
                console.log(!el1.projectActivity.length  , projectLogicV2,"el1.projectActivity.length > 0 && projectLogicV2")
                if(!el1.projectActivity.length && projectLogicV2){
                    projectDetails.push({
                        userId : params.userid,
                        eachProject:[],
                        projectSummary: el1.projectSummary, 
                        "score": 0,
                        "weightage": gradingReportFormula?.weightage?.project,
                    })
                }
            })
        
            return {success : true, data : projectDetails, message : "Project score obtained successfully."};
          }else{
            return {success : true, data : [{
                "obtainedScore": 0,
                "totalScore": 100,
                "totalProjectScore": "0",
                "weightage": gradingReportFormula.weightage.project
              }], message : "No data found"}
          }
          
    } catch (error) {
        return {success : false, message : error};
    }
}
let getChannelPartnerAssessmentReport = async (params, formulaGradingReportData)=>{
    try{
        const gradingReportFormula = formulaGradingReportData.data[0]
        let matchjson={};        
        if (params.courseid && params.userid && params.batchid) {
            matchjson = { "batch_details.batch_id": params.batchid , "course_details.course_id": params.courseid, "users.userid": params.userid }
        }else {
            matchjson = { "batch_details.batch_id": params.batchid , "course_details.course_id": params.courseid}
        }
       let matchData = {
            database: 'user',
            model: 'assessment_info',
            docType: 1,
           query: [
               { $match: matchjson },
               { $unwind: "$users" },
               { $group: {
                       "_id": "$users.userid",
                       allAssessment: {
                           $push: {
                               "userId": "$users.userid",
                               "courseid": "$users.courseid",
                               "batchid": "$users.batchid",
                               "email": "$users.email",
                               "assessmentType": "$users.assessment_type",
                               "totalmarks": "$users.totalmarks",
                               "marksobtained": "$users.marksobtained",
                               "attendanceStatus": "$users.attendanceStatus"
                           }
                       }
                   }
               }
           ]
        }      
        if (params.courseid && params.userid && params.batchid) {
            matchData.query.splice(2, 0, {$match : { "users.userid": params.userid}})
        }
        let matchResponse = await invoke.makeHttpCall("post", "aggregateData", matchData);  
        if(matchResponse.data && matchResponse.data.length > 0){
            var assessmentDetails=[]
            matchResponse.data.forEach(el=>{
                if(el.allAssessment.length>0){
                var assessmentObj={
                    userId:el._id,
                    eachAssessment:[]
                }        
                var firstAssessmentScore= 0
                var secondAssessmentScore= 0
                var thirdAssessmentScore= 0
                var finalAssessmentScore= 0
                const preTest=el.allAssessment.find(el2=>el2.assessmentType=='Pre-assessment')
                if(preTest){
                    assessmentObj.eachAssessment.push({
                    "obtainedScore": preTest.marksobtained,
                    "maxScore": preTest.totalmarks,
                    "name": "pre",
                    "attendanceStatus": preTest.attendanceStatus
                 })
                }
                const test1= el.allAssessment.find(el2=>el2.assessmentType=='Test1')
                if(test1){
                    firstAssessmentScore=(test1.marksobtained/test1.totalmarks)
                    assessmentObj.eachAssessment.push({
                        "obtainedScore": test1.marksobtained,
                        "maxScore": test1.totalmarks,
                        "name": "1st",
                        "attendanceStatus": test1.attendanceStatus
                    })
                }
                const test2= el.allAssessment.find(el2=>el2.assessmentType=='Test2')
                if(test2){
                    secondAssessmentScore=(test2.marksobtained/test2.totalmarks)
                    assessmentObj.eachAssessment.push({
                        "obtainedScore": test2.marksobtained,
                        "maxScore": test2.totalmarks,
                        "name": "2nd",
                        "attendanceStatus": test2.attendanceStatus
                    })
                }
                const test3= el.allAssessment.find(el2=>el2.assessmentType=='Test3')
                if(test3){
                    thirdAssessmentScore=(test3.marksobtained/test3.totalmarks)
                    assessmentObj.eachAssessment.push({
                        "obtainedScore": test3.marksobtained,
                        "maxScore": test3.totalmarks,
                        "name": "3rd",
                        "attendanceStatus": test3.attendanceStatus
                    })
                }
                const test4= el.allAssessment.find(el2=>el2.assessmentType=='Test4')
                if(test4){
                    finalAssessmentScore=(test4.marksobtained/test4.totalmarks)
                    assessmentObj.eachAssessment.push({
                        "obtainedScore": test4.marksobtained,
                        "maxScore": test4.totalmarks,
                        "name": "Final",
                        "attendanceStatus": test4.attendanceStatus
                    })
                }
                assessmentObj.score=((firstAssessmentScore+secondAssessmentScore+thirdAssessmentScore+finalAssessmentScore)/4)*gradingReportFormula.weightage.assessment
                assessmentObj.score= parseFloat(assessmentObj.score).toFixed(2)
                assessmentObj.weightage= gradingReportFormula.weightage.assessment
               assessmentDetails.push(assessmentObj)
            }
            })
            return { success: true, data: assessmentDetails }
        }else{
            return { success: true, data: [], message: "No Assessment data found" }
        }
    }catch(error){
        return {success : false , message : error}
    }
}
let upsertChannelPartnerReport = async (params, channelPartnerReportObj)=>{
    try{
        var updatedQuery = {
        database: 'user',
        model: 'channelPartnerGradingReport',
        docType: 1,
        options: { upsert: true },
        query: {
            "filter": { batchId: params.batchid, courseId: params.courseid, userId: params.userid },
            "update": channelPartnerReportObj
        }
    };     
    let updatedData = await invoke.makeHttpCall("post", "insert", updatedQuery);  
    }catch(error){
        error = (error.message) ? error.message : error
        return {success : false , message : error}
    }
}
let adminUpdateChannelPartner = async (params, channelPartnerReportArr)=>{
    try{
        var matchjson;
        if (params.userid && params.batchid) {
            matchjson = { "batchId": params.batchid , "userId": params.userid,"courseId" : params.courseid}
        } else {
            matchjson = { "batchId": params.batchid,"courseId" : params.courseid }
        }

        var postdata = {
            database: 'user',
            model: 'channelPartnerGradingReport',
            docType: 0,
            query: matchjson
        };
        await invoke.makeHttpCall("post", "deleteMany", postdata)

        const chunkSize = 100;
        for (let i = 0; i < channelPartnerReportArr.length; i += chunkSize) {
        var chunk = channelPartnerReportArr.slice(i, i + chunkSize);
            var postdata2 = {
                database: 'user',
                model: 'channelPartnerGradingReport',
                docType: 0,
                query: chunk
            };
        await invoke.makeHttpCall("post", "insert", postdata2);
        }
        return {success : true , message : "Score Calculated Successfully!"}
    }catch(error){
        console.log("error->", error.message)
        return {success : false , message : error}
    }
}
let getEspAssessmentReport = async (params)=>{
    try {
        let matchData = {
            database: 'user',
            model: 'assessment_info',
            docType: 1,
            query: [
                {$match:{"batch_details.batch_id": params.batchid,"course_details.course_id" : params.courseid }},
                { $unwind: "$users"},
                {$lookup:{from:"users_v2",localField:"users.userid",foreignField:"user_id",as:"userArr"}},
                {$replaceRoot: { newRoot: { $mergeObjects: [ { $arrayElemAt: [ "$userArr", 0 ] }, "$$ROOT" ] }}},
                { $group: {
                        _id: {userId:"$users.userid"}, 
                        learnerName:{$first:"$full_name"},
                        email:{$first:"$emailObject.email"},
                        attendanceStatus:{$first:"$users.attendanceStatus"},
                        courseName:{$first:"$course_details.course_name"},
                        assessments: {
                            $push: {
                                attendanceStatus:"$users.attendanceStatus",
                                assessmentType:"$users.assessment_type",
                                totalMark:"$users.totalmarks",
                                markObtained: "$users.marksobtained",
                                percentage:"$users.percentage",
                                section: "$users.section"
                }}}},
                 {$match:{"assessments.assessmentType" : "Pre-assessment"}}
            ]
        }
        if (params.courseid && params.userid && params.batchid) {
            matchData.query.splice(2, 0, {$match : { "users.userid": params.userid}},)
            const getLearnerDtl = matchData.query[5].$group
            getLearnerDtl.department = {$first:"$department"},
            getLearnerDtl.collegeName = {$first:"$org_dtl.org_name"}
        }else{  
        if ( params.searchString!== undefined && params.searchString !== "") {
            matchData.query.push({ $match:{$or:[
            {learnerName: { $regex: params.searchString, $options: 'i' }},
            {email: { $regex: params.searchString, $options: 'i' }} ]} })
        }
        if (params.pageNumber == "all") {
            matchData.query.push({
                $facet: {
                totalCount: [{ $count: "count" }],
                documents: [{ $sort: { "learnerName": 1 } }]
                }
            })
        } else {
            const limit_ = 10
            const skip_ = parseInt(params.pageNumber) * limit_
            matchData.query.push({
                $facet: {
                totalCount: [{ $count: "count" }],
                documents: [
                    { $sort: { "learnerName": 1 } },
                    { $skip: skip_ },
                    { $limit: limit_ }]
                }
            })
        }
    }
        let matchResponse = await invoke.makeHttpCall("post", "aggregateData", matchData);
        if (matchResponse.data && matchResponse.data.length > 0) {
            if(!params.userid ){
            return { success: true, data: matchResponse.data[0].documents,totalCount:matchResponse.data[0].totalCount[0].count }
            }else{
                return { success: true, data:matchResponse.data} 
            }
        } else{
            return { success: false, message: "No Data Found" } 
        }  
    } catch (error) {
        if(error && error.code=='ECONNREFUSED'){
            return {success:false,message:msg[0].MSG000,status:msg[0].status}
        }else{
            return error
        }
    }
}

//----------- cron test report calling----------
async function getAllValidBatchCourseUsers() {
    let date = moment().format("YYYY-MM-DD")
    var pipeline = [
        {
            $match: {
                "user_details": { $exists: true },
                "course_details": { $exists: true },
                batchstartdate: { $ne: null },
                batchenddate: { $ne: null }
            }
        },
        { $unwind: "$course_details" },
        {
            $addFields: {
                batchStartDateStr: {
                    $dateToString: {
                        date: { $add: ["$batchstartdate", 8 * 60 * 60 * 1000] },
                        format: "%Y-%m-%d"
                    }
                },
                batchEndDateStr: {
                    $dateToString: {
                        date: { $add: ["$batchenddate", 8 * 60 * 60 * 1000] },
                        format: "%Y-%m-%d"
                    }
                }
            }
        },
        {
            $addFields: {
                batchStatus: {
                    $cond: {
                        if: {
                            $and: [
                                { $gte: [date, "$batchStartDateStr"] },
                                { $lte: [date, "$batchEndDateStr"] }
                            ]
                        },
                        then: "Ongoing",
                        else: {
                            $cond: {
                                if: { $lt: [date, "$batchStartDateStr"] },
                                then: "Upcoming",
                                else: "Completed"
                            }
                        }
                    }
                }
            }
        },
        {
            $match: {
                batchStatus: "Ongoing"
            }
        },
        {
            $lookup: {
                from: "courses",
                let: { courseId: "$course_details.id" },
                pipeline: [
                    {
                        $match: {
                            $expr: {
                                $and: [
                                    { $eq: ["$course_id", "$$courseId"] },
                                    { $eq: ["$is_published", true] },
                                    { $eq: ["$is_active", true] }
                                ]
                            }
                        }
                    }
                ],
                as: "coursemaster"
            }
        },
        {
            $unwind: {
                path: "$coursemaster",
                preserveNullAndEmptyArrays: true
            }
        },
        {
            $project: {
                _id: 0,
                batchid: 1,
                batchname: 1,
                courseid: "$course_details.id",
                courseName: "$course_details.name",
                course_type: "$coursemaster.course_type",
                batchStatus: 1
            }
        }
    ]
    var result = await invoke.makeHttpCall("post", "aggregateData", {
        database: "course",
        model: "batch_details",
        docType: 1,
        query: pipeline
    })
    return result.data || []
}
// softskill courseType
async function getAdminSoftSkillsReport(params) {
    try {
        let [
            formulaGradingReportData,
            batchDetailsData
        ] = await Promise.all([
            getFormulaGradingReport(params),
            getBatchDetailsApiRevamp(params)
        ])
        if (formulaGradingReportData.success && batchDetailsData.success) {
            const assessmentReportFormula = formulaGradingReportData.data[0]
            var [
                softSkillsPreAssessmentReportData,
                softSkillsMidAssessmentReportData,
                softSkillsFinalAssessmentReportData
            ] = await Promise.all([
                getSspreAssessmentReport(params),
                assessmentReportFormula.weightage.midAssessment != 0 ? getSsMidAssessmentReport(params, formulaGradingReportData) : Promise.resolve({ success: false, data: [] }),
                assessmentReportFormula.weightage.finalAssessment != 0 ? getSsFinalAssessmentReport(params, formulaGradingReportData) : Promise.resolve({ success: false, data: [] }),
            ])
            if (
                softSkillsPreAssessmentReportData.success || softSkillsMidAssessmentReportData.success
                || softSkillsFinalAssessmentReportData.success
            ) {
                const softSkillsReportArr = []

                batchDetailsData.data.forEach(learnerRow => {
                    var softSkillsReportObj = {}
                    softSkillsReportObj.userId = learnerRow.userid
                    softSkillsReportObj.courseId = learnerRow.courseid
                    softSkillsReportObj.batchId = learnerRow.batchid
                    softSkillsReportObj.email = learnerRow.email
                    softSkillsReportObj.learnerName = learnerRow.learnerName
                    softSkillsReportObj.finalScore = 0
                    softSkillsReportObj.gradePoint = 0
                    softSkillsReportObj.gradeLetter = ''

                    softSkillsReportObj.preAssessment = {
                        obtainedScore: 0,
                        maxScore: 0,
                        preAttendanceStatus: ''
                    }
                    softSkillsReportObj.midAssessment = {
                        score: 0,
                        weightage: assessmentReportFormula.weightage.midAssessment,
                        obtainedScore: 0,
                        maxScore: 0,
                        midAttendanceStatus: ''
                    }
                    softSkillsReportObj.finalAssessment = {
                        score: 0,
                        weightage: assessmentReportFormula.weightage.finalAssessment,
                        obtainedScore: 0,
                        maxScore: 0,
                        finalAttendanceStatus: ''
                    }
                    softSkillsReportObj.assessmentScore = {
                        score: 0,
                        weightage: 0,
                        eachAssessment: []
                    }

                    if (softSkillsPreAssessmentReportData.data.length > 0) {
                        let obj5 = softSkillsPreAssessmentReportData.data.find(el => el.userId == learnerRow.userid)
                        if (typeof obj5 != 'undefined') {
                            softSkillsReportObj.preAssessment = {
                                obtainedScore: parseInt(obj5.preAssessmentScore),
                                maxScore: parseInt(obj5.maxScore),
                                preAttendanceStatus: obj5.preAttendanceStatus,

                            }
                        }
                    }
                    if (softSkillsMidAssessmentReportData.data.length > 0 && assessmentReportFormula.weightage.midAssessment != 0) {
                        let obj7 = softSkillsMidAssessmentReportData.data.find(el => el.userId == learnerRow.userid)
                        if (typeof obj7 != 'undefined') {
                            softSkillsReportObj.midAssessment = {
                                score: parseFloat(obj7.score),
                                weightage: parseInt(obj7.weightage),
                                obtainedScore: parseInt(obj7.midAssessmentScore),
                                maxScore: parseInt(obj7.maxScore),
                                midAttendanceStatus: obj7.midAttendanceStatus,
                            }
                            softSkillsReportObj.finalScore += parseFloat(obj7.score)
                        }
                    }
                    if (softSkillsFinalAssessmentReportData.data.length > 0 && assessmentReportFormula.weightage.postAssessment != 0) {
                        let obj2 = softSkillsFinalAssessmentReportData.data.find(el => el.userId == learnerRow.userid)
                        if (typeof obj2 != 'undefined') {
                            softSkillsReportObj.finalAssessment = {
                                score: parseFloat(obj2.score),
                                weightage: parseInt(obj2.weightage),
                                obtainedScore: parseInt(obj2.finalAssessmentScore),
                                maxScore: parseInt(obj2.maxScore),
                                finalAttendanceStatus: obj2.finalAttendanceStatus,
                            }
                            softSkillsReportObj.finalScore += parseFloat(obj2.score)
                        }
                    }

                    if (softSkillsPreAssessmentReportData.data.length > 0) {
                        softSkillsReportObj.assessmentScore.eachAssessment.push({
                            'obtainedScore': softSkillsReportObj.preAssessment.obtainedScore,
                            'maxScore': softSkillsReportObj.preAssessment.maxScore,
                            'name': 'pre',
                            'attendanceStatus': softSkillsReportObj.preAssessment.preAttendanceStatus,
                        })
                    }


                    if (assessmentReportFormula.weightage.midAssessment > 0) {
                        softSkillsReportObj.assessmentScore.score += softSkillsReportObj.midAssessment.score
                        softSkillsReportObj.assessmentScore.weightage += softSkillsReportObj.midAssessment.weightage
                        softSkillsReportObj.assessmentScore.eachAssessment.push({
                            'obtainedScore': softSkillsReportObj.midAssessment.obtainedScore,
                            'maxScore': softSkillsReportObj.midAssessment.maxScore,
                            'name': 'mid',
                            'attendanceStatus': softSkillsReportObj.midAssessment.midAttendanceStatus,
                        })
                    }
                    if (assessmentReportFormula.weightage.finalAssessment > 0) {
                        softSkillsReportObj.assessmentScore.score += softSkillsReportObj.finalAssessment.score
                        softSkillsReportObj.assessmentScore.weightage += softSkillsReportObj.finalAssessment.weightage
                        softSkillsReportObj.assessmentScore.eachAssessment.push({
                            'obtainedScore': softSkillsReportObj.finalAssessment.obtainedScore,
                            'maxScore': softSkillsReportObj.finalAssessment.maxScore,
                            'name': 'final',
                            'attendanceStatus': softSkillsReportObj.finalAssessment.finalAttendanceStatus,
                        })
                    }
                    const batchStartDate = batchDetailsData.data[0].batchstartdate
                    let gradeobj = getGradePointNdLetter(batchStartDate, softSkillsReportObj.finalScore)
                    softSkillsReportObj.gradePoint = gradeobj.gradePoint;
                    softSkillsReportObj.gradeLetter = gradeobj.gradeLetter;
                    softSkillsReportObj.finalScore = (softSkillsReportObj.finalScore).toFixed(2)
                    softSkillsReportArr.push(softSkillsReportObj)
                })
                if (params.userid) {
                    await upsertSoftSkillsReport(params, softSkillsReportArr[0])
                    const batchStartDate = batchDetailsData.data[0].batchstartdate
                    var gradeScoreNdPointDtl = await gradeScoreNdPointDetails(batchStartDate)
                    softSkillsReportArr[0].gradeScoreNdPointDetails = gradeScoreNdPointDtl
                    return { success: true, data: softSkillsReportArr[0] }
                } else {
                    const updateRes = await adminUpdateSoftSkills(params, softSkillsReportArr)
                    return { success: updateRes.success, updateRes }
                }
            }
            else {
                return { success: false, message: "Error in Formula" }
            }
        } else {
            return { success: false, message: "Error in grading report" }
        }
    } catch (error) {
        console.log("error", error)
        error = (error.message) ? error.message : error
        return { success: false, message: error }
    }
}
//  coreengineering courseType
async function getAdminCoreEngineeringReport(params) {
    try {
        let [
            formulaGradingReportData,
            batchDetailsData
        ] = await Promise.all([
            getFormulaGradingReport(params),
            getBatchDetailsApiRevamp(params)
        ])
        if (formulaGradingReportData.success && batchDetailsData.success) {
            const assessmentReportFormula = formulaGradingReportData.data[0]
            const getWeekElapsedData = await getWeekElapsed(batchDetailsData.data[0].batchstartdate, assessmentReportFormula)
            if (getWeekElapsedData.success) {
                let projectLogicV2 = batchDetailsData?.data[0]?.projectLogicV2
                var [
                    coreEngineeringSelfLearningReportData,
                    coreEngineeringProjectReportData,
                    coreEngineeringPreAssessmentReportData,
                    coreEngineeringFirstAssessmentReportData,
                    coreEngineeringSecondAssessmentReportData,
                    coreEngineeringFinalAssessmentReportData
                ] = await Promise.all([
                    assessmentReportFormula.weightage.selfLearning != 0 ? getCeSelfLearningReport(params, formulaGradingReportData) : Promise.resolve({ success: false, data: [] }),
                    assessmentReportFormula.weightage.project != 0 ? getCeProjectReport(params, formulaGradingReportData, projectLogicV2) : Promise.resolve({ success: false, data: [] }),
                    ITCoreEngpreAssessmentReport(params),
                    assessmentReportFormula.weightage.firstAssessment != 0 ? getCeFirstAssessmentReport(params, formulaGradingReportData) : Promise.resolve({ success: false, data: [] }),
                    assessmentReportFormula.weightage.secondAssessment != 0 ? getCeSecondAssessmentReport(params, formulaGradingReportData) : Promise.resolve({ success: false, data: [] }),
                    assessmentReportFormula.weightage.finalAssessment != 0 ? getCeFinalAssessmentReport(params, formulaGradingReportData) : Promise.resolve({ success: false, data: [] }),
                ])
                if (coreEngineeringSelfLearningReportData.success || coreEngineeringProjectReportData.success || coreEngineeringFirstAssessmentReportData.success
                    || coreEngineeringSecondAssessmentReportData.success
                    || coreEngineeringFinalAssessmentReportData.success || coreEngineeringPreAssessmentReportData.success
                ) {
                    const coreEngReportArr = []
                    batchDetailsData.data.forEach(learnerRow => {
                        var coreEngReportObj = {}
                        coreEngReportObj.userId = learnerRow.userid
                        coreEngReportObj.courseId = learnerRow.courseid
                        coreEngReportObj.batchId = learnerRow.batchid
                        coreEngReportObj.email = learnerRow.email
                        coreEngReportObj.learnerName = learnerRow.learnerName
                        coreEngReportObj.finalScore = 0
                        coreEngReportObj.gradePoint = 0
                        coreEngReportObj.gradeLetter = ''
                        coreEngReportObj.selfLearning = {
                            "score": 0,
                            "weightage": assessmentReportFormula.weightage.selfLearning,
                            "obtainedScore": 0,
                            "nosOfTopicCompleted": 0,
                            "totalNosOfTopics": 0,
                            "totalDurationSpent": 0,
                            sumObtainedScorePercentage: 0,
                            "weekElapsed": parseInt(getWeekElapsedData.data.weekElapsed),
                            "totalSelflearningWeek": parseInt(getWeekElapsedData.data.totalSelflearningWeek),
                            weekWiseScore: []
                        }
                        coreEngReportObj.project = {
                            score: 0,
                            weightage: assessmentReportFormula.weightage.project,
                            obtainedScore: 0,
                            maxScore: 0
                        }
                        coreEngReportObj.preAssessment = {
                            obtainedScore: 0,
                            maxScore: 0,
                            preAttendanceStatus: ''
                        }
                        coreEngReportObj.firstAssessment = {
                            score: 0,
                            weightage: assessmentReportFormula.weightage.firstAssessment,
                            obtainedScore: 0,
                            maxScore: 0,
                            firstAttendanceStatus: ''
                        }
                        coreEngReportObj.secondAssessment = {
                            score: 0,
                            weightage: assessmentReportFormula.weightage.secondAssessment,
                            obtainedScore: 0,
                            maxScore: 0,
                            secondAttendanceStatus: ''
                        }
                        coreEngReportObj.finalAssessment = {
                            score: 0,
                            weightage: assessmentReportFormula.weightage.finalAssessment,
                            obtainedScore: 0,
                            maxScore: 0,
                            finalAttendanceStatus: ''
                        }
                        coreEngReportObj.assessmentScore = {
                            score: 0,
                            weightage: 0,
                            eachAssessment: []
                        }
                        if (coreEngineeringSelfLearningReportData.data.length > 0 && assessmentReportFormula.weightage.selfLearning != 0) {
                            let obj1 = coreEngineeringSelfLearningReportData.data.find(el => el.userId == learnerRow.userid)
                            if (typeof obj1 != 'undefined') {
                                coreEngReportObj.selfLearning = {
                                    score: (parseFloat(obj1.score) > parseInt(obj1.weightage)) ? parseFloat(obj1.weightage) : parseFloat(obj1.score),
                                    weightage: parseInt(obj1.weightage),
                                    obtainedScore: (parseFloat(obj1.score) > parseInt(obj1.weightage)) ? parseFloat(obj1.weightage) : parseFloat(obj1.score),
                                    weekElapsed: parseInt(getWeekElapsedData.data.weekElapsed),
                                    totalSelflearningWeek: parseInt(getWeekElapsedData.data.totalSelflearningWeek),
                                    nosOfTopicCompleted: parseInt(obj1.nosOfTopicCompleted),
                                    totalNosOfTopics: parseInt(obj1.totalNosOfTopics),
                                    totalDurationSpent: parseInt(obj1.durationSpent),
                                    sumObtainedScorePercentage: parseInt(obj1.sumObtainedScorePercentage),
                                    weekWiseScore: obj1.weekWiseScore
                                }
                                coreEngReportObj.finalScore += parseFloat(obj1.score)
                            }
                        }
                        if (coreEngineeringProjectReportData.data.length > 0 && assessmentReportFormula.weightage.project != 0) {
                            let obj5 = coreEngineeringProjectReportData.data.find(el => el.userId == learnerRow.userid)
                            if (typeof obj5 != 'undefined') {
                                coreEngReportObj.project = {
                                    score: parseFloat(obj5.totalProjectScore),
                                    weightage: parseFloat(obj5.weightage),
                                    obtainedScore: parseFloat(obj5.obtainedScore),
                                    maxScore: parseFloat(obj5.totalScore),
                                    multiple: obj5.multiple
                                }
                                coreEngReportObj.finalScore += parseFloat(obj5.totalProjectScore)
                            }
                        }
                        if (coreEngineeringFirstAssessmentReportData.data.length > 0 && assessmentReportFormula.weightage.firstAssessment != 0) {
                            let obj5 = coreEngineeringFirstAssessmentReportData.data.find(el => el.userId == learnerRow.userid)
                            if (typeof obj5 != 'undefined') {
                                coreEngReportObj.firstAssessment = {
                                    score: parseFloat(obj5.score),
                                    weightage: parseInt(obj5.weightage),
                                    obtainedScore: parseInt(obj5.firstAssessmentScore),
                                    maxScore: parseInt(obj5.maxScore),
                                    firstAttendanceStatus: obj5.firstAttendanceStatus
                                }
                                coreEngReportObj.finalScore += parseFloat(obj5.score)
                            }
                        }
                        if (coreEngineeringPreAssessmentReportData.data.length > 0) {
                            let objCore = coreEngineeringPreAssessmentReportData.data.find(el => el.userId == learnerRow.userid)
                            if (typeof objCore != 'undefined') {
                                coreEngReportObj.preAssessment = {
                                    obtainedScore: parseInt(objCore.preAssessmentScore),
                                    maxScore: parseInt(objCore.maxScore),
                                    preAttendanceStatus: objCore.preAttendanceStatus
                                }
                            }
                        }
                        if (coreEngineeringSecondAssessmentReportData.data.length > 0 && assessmentReportFormula.weightage.secondAssessment != 0) {
                            let obj7 = coreEngineeringSecondAssessmentReportData.data.find(el => el.userId == learnerRow.userid)
                            if (typeof obj7 != 'undefined') {
                                coreEngReportObj.secondAssessment = {
                                    score: parseFloat(obj7.score),
                                    weightage: parseInt(obj7.weightage),
                                    obtainedScore: parseInt(obj7.secondAssessmentScore),
                                    maxScore: parseInt(obj7.maxScore),
                                    secondAttendanceStatus: obj7.secondAttendanceStatus
                                }
                                coreEngReportObj.finalScore += parseFloat(obj7.score)
                            }
                        }
                        if (coreEngineeringFinalAssessmentReportData.data.length > 0 && assessmentReportFormula.weightage.postAssessment != 0) {
                            let obj2 = coreEngineeringFinalAssessmentReportData.data.find(el => el.userId == learnerRow.userid)
                            if (typeof obj2 != 'undefined') {
                                coreEngReportObj.finalAssessment = {
                                    score: parseFloat(obj2.score),
                                    weightage: parseInt(obj2.weightage),
                                    obtainedScore: parseInt(obj2.finalAssessmentScore),
                                    maxScore: parseInt(obj2.maxScore),
                                    finalAttendanceStatus: obj2.finalAttendanceStatus
                                }
                                coreEngReportObj.finalScore += parseFloat(obj2.score)
                            }
                        }

                        if (coreEngineeringPreAssessmentReportData.data.length > 0) {
                            coreEngReportObj.assessmentScore.eachAssessment.push({
                                'obtainedScore': coreEngReportObj.preAssessment.obtainedScore,
                                'maxScore': coreEngReportObj.preAssessment.maxScore,
                                'name': 'Pre',
                                'attendanceStatus': coreEngReportObj.preAssessment.preAttendanceStatus,
                            })
                        }
                        if (assessmentReportFormula.weightage.firstAssessment > 0) {
                            coreEngReportObj.assessmentScore.score += coreEngReportObj.firstAssessment.score
                            coreEngReportObj.assessmentScore.weightage += coreEngReportObj.firstAssessment.weightage
                            coreEngReportObj.assessmentScore.eachAssessment.push({
                                'obtainedScore': coreEngReportObj.firstAssessment.obtainedScore,
                                'maxScore': coreEngReportObj.firstAssessment.maxScore,
                                'name': 'first',
                                'attendanceStatus': coreEngReportObj.firstAssessment.firstAttendanceStatus,
                            })
                        }
                        if (assessmentReportFormula.weightage.secondAssessment > 0) {
                            coreEngReportObj.assessmentScore.score += coreEngReportObj.secondAssessment.score
                            coreEngReportObj.assessmentScore.weightage += coreEngReportObj.secondAssessment.weightage
                            coreEngReportObj.assessmentScore.eachAssessment.push({
                                'obtainedScore': coreEngReportObj.secondAssessment.obtainedScore,
                                'maxScore': coreEngReportObj.secondAssessment.maxScore,
                                'name': 'second',
                                'attendanceStatus': coreEngReportObj.secondAssessment.secondAttendanceStatus,
                            })
                        }
                        if (assessmentReportFormula.weightage.finalAssessment > 0) {
                            coreEngReportObj.assessmentScore.score += coreEngReportObj.finalAssessment.score
                            coreEngReportObj.assessmentScore.weightage += coreEngReportObj.finalAssessment.weightage
                            coreEngReportObj.assessmentScore.eachAssessment.push({
                                'obtainedScore': coreEngReportObj.finalAssessment.obtainedScore,
                                'maxScore': coreEngReportObj.finalAssessment.maxScore,
                                'name': 'final',
                                'attendanceStatus': coreEngReportObj.finalAssessment.finalAttendanceStatus,
                            })
                        }
                        const batchStartDate = batchDetailsData.data[0].batchstartdate
                        let gradeobj = getGradePointNdLetter(batchStartDate, coreEngReportObj.finalScore)
                        coreEngReportObj.gradePoint = gradeobj.gradePoint;
                        coreEngReportObj.gradeLetter = gradeobj.gradeLetter;
                        coreEngReportObj.finalScore = (coreEngReportObj.finalScore).toFixed(2)
                        coreEngReportArr.push(coreEngReportObj)
                    })
                    if (params.userid) {
                        await upsertCoreEngineeringReport(params, coreEngReportArr[0])
                        const batchStartDate = batchDetailsData.data[0].batchstartdate
                        var gradeScoreNdPointDtl = await gradeScoreNdPointDetails(batchStartDate)
                        coreEngReportArr[0].gradeScoreNdPointDetails = gradeScoreNdPointDtl
                        return { success: true, data: coreEngReportArr[0] }
                    } else {
                        const updateRes = await adminUpdateCoreEngineering(params, coreEngReportArr);
                        return { success: updateRes.success, updateRes }
                    }
                } else {
                    return { success: false, message: "Error in card score calculation" }
                }
            } else {
                return { success: false, message: "Error in Formula" }
            }
        } else {
            return { success: false, message: "Error in grading report" }
        }
    } catch (error) {
        error = (error.message) ? error.message : error
        return { success: false, message: error }
    }
}
// IT courseType
async function getAdminLearnerReport(params) {
    try {
        let [
            formulaGradingReportData,
            batchDetailsData
        ] = await Promise.all([
            getFormulaGradingReport(params),
            getBatchDetailsApiRevamp(params)
        ])
        if (formulaGradingReportData.success && batchDetailsData.success) {
            const assessmentReportFormula = formulaGradingReportData.data[0]
            let projectLogicV2 = batchDetailsData?.data[0]?.projectLogicV2
            var [
                ITCourseSelfLearningReportData,
                ITCourseAttendanceReportData,
                ITCourseAssignmentReportData,
                ITCourseProjectReportData,
                ITCourseAssessmentReportData,
                getITCourseMidAssessmentReportData,
                getITCoursePreAssessmentReportData,
                ITCourseQuizReportData
            ] = await Promise.all([
                assessmentReportFormula.weightage.selfLearning != 0 ? getITCourseSelfLearningReport(params, formulaGradingReportData) : Promise.resolve({ success: false, data: [] }),
                assessmentReportFormula.weightage.attendance != 0 ? getITCourseAttendanceReport(params, formulaGradingReportData) : Promise.resolve({ success: false, data: [] }),
                assessmentReportFormula.weightage.assignment != 0 ? getITCourseAssignmentReport(params, formulaGradingReportData) : Promise.resolve({ success: false, data: [] }),
                assessmentReportFormula.weightage.project != 0 ? getITCourseProjectReport(params, formulaGradingReportData, projectLogicV2) : Promise.resolve({ success: false, data: [] }),
                assessmentReportFormula.weightage.postAssessment != 0 ? getITCourseAssessmentReport(params, formulaGradingReportData) : Promise.resolve({ success: false, data: [] }),
                assessmentReportFormula.weightage.midAssessment != 0 ? getITCourseMidAssessmentReport(params, formulaGradingReportData) : Promise.resolve({ success: false, data: [] }),
                ITCoreEngpreAssessmentReport(params),
                assessmentReportFormula.weightage.quiz != 0 ? getITCourseQuizReport(params, formulaGradingReportData) : Promise.resolve({ success: false, data: [] })
            ])
            if (ITCourseSelfLearningReportData.success || ITCourseAttendanceReportData.success || ITCourseAssignmentReportData.success || ITCourseProjectReportData.success || ITCourseAssessmentReportData.success || ITCourseQuizReportData.success || getITCourseMidAssessmentReportData.success || getITCoursePreAssessmentReportData.success) {
                const ITCourseReportArr = []
                batchDetailsData.data.forEach(learnerRow => {
                    var ITCourseReportObj = {}
                    ITCourseReportObj.userId = learnerRow.userid
                    ITCourseReportObj.courseId = learnerRow.courseid
                    ITCourseReportObj.batchId = learnerRow.batchid
                    ITCourseReportObj.email = learnerRow.email
                    ITCourseReportObj.learnerName = learnerRow.learnerName
                    ITCourseReportObj.finalScore = 0
                    ITCourseReportObj.gradePoint = 0
                    ITCourseReportObj.gradeLetter = ''
                    ITCourseReportObj.selfLearning = {
                        "score": 0,
                        "weightage": assessmentReportFormula.weightage.selfLearning,
                        "obtainedScore": 0,
                        "nosOfTopicCompleted": 0,
                        "totalNosOfTopics": 0,
                        "totalDurationSpent": 0,
                        sumObtainedScorePercentage: 0,
                        topicDetails: []
                    }
                    ITCourseReportObj.postAssessment = {
                        score: 0,
                        weightage: assessmentReportFormula.weightage.postAssessment,
                        obtainedScore: 0,
                        maxScore: 0,
                        postAttendanceStatus: ''
                    }
                    ITCourseReportObj.preAssessment = {
                        obtainedScore: 0,
                        maxScore: 0,
                        preAttendanceStatus: ''
                    }
                    ITCourseReportObj.quiz = {
                        score: 0,
                        weightage: assessmentReportFormula.weightage.quiz,
                        eachQuiz: []
                    }
                    ITCourseReportObj.attendance = {
                        score: 0,
                        weightage: assessmentReportFormula.weightage.attendance,
                        obtainedScore: 0,
                        noOfSessionPresent: 0,
                        totalSession: 0,
                    }
                    ITCourseReportObj.project = {
                        score: 0,
                        weightage: assessmentReportFormula.weightage.project,
                        obtainedScore: 0,
                        maxScore: 0
                    }
                    ITCourseReportObj.assignment = {
                        score: 0,
                        weightage: assessmentReportFormula.weightage.assignment,
                        eachAssignment: []
                    }
                    ITCourseReportObj.midAssessment = {
                        score: 0,
                        weightage: assessmentReportFormula.weightage.midAssessment,
                        obtainedScore: 0,
                        maxScore: 0,
                        midAttendanceStatus: ''
                    }
                    ITCourseReportObj.assessmentScore = {
                        score: 0,
                        weightage: 0,
                        eachAssessment: []
                    }
                    if (ITCourseSelfLearningReportData.data.length > 0 && assessmentReportFormula.weightage.selfLearning != 0) {
                        let obj1 = ITCourseSelfLearningReportData.data.find(el => el.userId == learnerRow.userid)
                        if (typeof obj1 != 'undefined') {
                            ITCourseReportObj.selfLearning = {
                                score: parseFloat(obj1.score),
                                weightage: parseInt(obj1.weightage),
                                obtainedScore: parseFloat(obj1.score),
                                nosOfTopicCompleted: parseInt(obj1.nosOfTopicCompleted),
                                totalNosOfTopics: parseInt(obj1.totalNosOfTopics),
                                totalDurationSpent: parseInt(obj1.durationSpent),
                                sumObtainedScorePercentage: parseInt(obj1.sumObtainedScorePercentage),
                                topicDetails: obj1.topicDetails
                            }
                            ITCourseReportObj.finalScore += parseFloat(obj1.score)
                        }
                    }
                    if (getITCoursePreAssessmentReportData.data.length > 0) {
                        let objPre = getITCoursePreAssessmentReportData.data.find(el => el.userId == learnerRow.userid)
                        if (typeof objPre != 'undefined') {
                            ITCourseReportObj.preAssessment = {
                                obtainedScore: parseInt(objPre.preAssessmentScore),
                                maxScore: parseInt(objPre.maxScore),
                                preAttendanceStatus: objPre.preAttendanceStatus,
                            }
                        }
                    }
                    if (ITCourseAssessmentReportData.data.length > 0 && assessmentReportFormula.weightage.postAssessment != 0) {
                        let obj2 = ITCourseAssessmentReportData.data.find(el => el.userId == learnerRow.userid)
                        if (typeof obj2 != 'undefined') {
                            ITCourseReportObj.postAssessment = {
                                score: parseFloat(obj2.score),
                                weightage: parseInt(obj2.weightage),
                                obtainedScore: parseInt(obj2.postAssessmentScore),
                                maxScore: parseInt(obj2.maxScore),
                                postAttendanceStatus: obj2.postAttendanceStatus
                            }
                            ITCourseReportObj.finalScore += parseFloat(obj2.score)
                        }
                    }
                    if (getITCourseMidAssessmentReportData.data.length > 0 && assessmentReportFormula.weightage.midAssessment != 0) {
                        let obj7 = getITCourseMidAssessmentReportData.data.find(el => el.userId == learnerRow.userid)
                        if (typeof obj7 != 'undefined') {
                            ITCourseReportObj.midAssessment = {
                                score: parseFloat(obj7.score),
                                weightage: parseInt(obj7.weightage),
                                obtainedScore: parseInt(obj7.midAssessmentScore),
                                maxScore: parseInt(obj7.maxScore),
                                midAttendanceStatus: obj7.midAttendanceStatus
                            }
                            ITCourseReportObj.finalScore += parseFloat(obj7.score)
                        }
                    }

                    if (getITCoursePreAssessmentReportData.data.length > 0) {
                        ITCourseReportObj.assessmentScore.eachAssessment.push({
                            'obtainedScore': ITCourseReportObj.preAssessment.obtainedScore,
                            'maxScore': ITCourseReportObj.preAssessment.maxScore,
                            'attendanceStatus': ITCourseReportObj.preAssessment.preAttendanceStatus,
                            'name': 'Pre'
                        })
                    }

                    if (assessmentReportFormula.weightage.midAssessment > 0) {
                        ITCourseReportObj.assessmentScore.score += ITCourseReportObj.midAssessment.score
                        ITCourseReportObj.assessmentScore.weightage += ITCourseReportObj.midAssessment.weightage
                        ITCourseReportObj.assessmentScore.eachAssessment.push({
                            'obtainedScore': ITCourseReportObj.midAssessment.obtainedScore,
                            'maxScore': ITCourseReportObj.midAssessment.maxScore,
                            'attendanceStatus': ITCourseReportObj.midAssessment.midAttendanceStatus,
                            'name': 'Mid'
                        })
                    }
                    if (assessmentReportFormula.weightage.postAssessment > 0) {
                        ITCourseReportObj.assessmentScore.score += ITCourseReportObj.postAssessment.score
                        ITCourseReportObj.assessmentScore.weightage += ITCourseReportObj.postAssessment.weightage
                        ITCourseReportObj.assessmentScore.eachAssessment.push({
                            'obtainedScore': ITCourseReportObj.postAssessment.obtainedScore,
                            'maxScore': ITCourseReportObj.postAssessment.maxScore,
                            'attendanceStatus': ITCourseReportObj.postAssessment.postAttendanceStatus,
                            'name': 'Post'
                        })
                    }
                    if (ITCourseQuizReportData.data.length > 0 && assessmentReportFormula.weightage.quiz != 0) {
                        let obj3 = ITCourseQuizReportData.data.find(el => el.email == learnerRow.email)
                        if (typeof obj3 != 'undefined') {
                            ITCourseReportObj.quiz = {
                                score: parseFloat(obj3.score),
                                weightage: parseInt(obj3.weightage),
                                eachQuiz: obj3.score_earned
                            }
                            ITCourseReportObj.finalScore += parseFloat(obj3.score)
                        }
                    }

                    if (ITCourseAttendanceReportData.data.length > 0 && assessmentReportFormula.weightage.attendance != 0) {
                        let obj4 = ITCourseAttendanceReportData.data.find(el => el.userId == learnerRow.userid)
                        if (typeof obj4 != 'undefined') {
                            ITCourseReportObj.attendance = {
                                score: parseFloat(obj4.score),
                                weightage: parseInt(obj4.weightage),
                                obtainedScore: parseFloat(obj4.obtainedScore),
                                noOfSessionPresent: parseFloat(obj4.noOfSessionPresent),
                                totalSession: parseFloat(obj4.totalSession),
                            }
                            ITCourseReportObj.finalScore += parseFloat(obj4.score)
                        }
                    }

                    if (ITCourseProjectReportData.data.length > 0 && assessmentReportFormula.weightage.project != 0) {
                        let obj5 = ITCourseProjectReportData.data.find(el => el.userId == learnerRow.userid)
                        if (typeof obj5 != 'undefined') {
                            ITCourseReportObj.project = {
                                score: parseFloat(obj5.totalProjectScore),
                                weightage: parseFloat(obj5.weightage),
                                obtainedScore: parseFloat(obj5.obtainedScore),
                                maxScore: parseFloat(obj5.totalScore),
                                multiple: obj5.multiple
                            }
                            ITCourseReportObj.finalScore += parseFloat(obj5.totalProjectScore)
                        }
                    }

                    if (ITCourseAssignmentReportData.data.length > 0 && assessmentReportFormula.weightage.assignment != 0) {
                        let obj6 = ITCourseAssignmentReportData.data.find(el => el.userId == learnerRow.userid)
                        if (typeof obj6 != 'undefined') {
                            ITCourseReportObj.assignment = {
                                score: parseFloat(obj6.totalAssignmentScore),
                                weightage: parseFloat(obj6.weightage),
                                eachAssignment: obj6.eachAssignment
                            }
                            ITCourseReportObj.finalScore += parseFloat(obj6.totalAssignmentScore)
                        }
                    }
                    const batchStartDate = batchDetailsData.data[0].batchstartdate
                    let gradeobj = getGradePointNdLetter(batchStartDate, ITCourseReportObj.finalScore)
                    ITCourseReportObj.gradePoint = gradeobj.gradePoint;
                    ITCourseReportObj.gradeLetter = gradeobj.gradeLetter;
                    ITCourseReportObj.finalScore = (ITCourseReportObj.finalScore).toFixed(2)
                    ITCourseReportArr.push(ITCourseReportObj)
                })
                if (params.userid) {
                    await upsertItcourseAssessementReport(params, ITCourseReportArr[0])
                    const batchStartDate = batchDetailsData.data[0].batchstartdate
                    var gradeScoreNdPointDtl = await gradeScoreNdPointDetails(batchStartDate)
                    ITCourseReportArr[0].gradeScoreNdPointDetails = gradeScoreNdPointDtl
                    return { success: true, data: ITCourseReportArr[0] }
                } else {
                    const updateRes = await adminUpdateItCourse(params, ITCourseReportArr)
                    return { success: updateRes.success, updateRes }
                }
            } else {
                return { success: false, message: "Error in card score calculation" }
            }
        } else {
            return { success: false, message: "Error in grading report" }
        }
    } catch (error) {
        console.log(error);
        return { success: false, message: error }
    }
}
// channelpartner courseType
async function getAdminChannelPartnerReport(params) {
    try {
        let [
            formulaGradingReportData,
            batchDetailsData
        ] = await Promise.all([
            getFormulaGradingReport(params),
            getBatchDetailsApiRevamp(params)
        ])
        if (formulaGradingReportData.success && batchDetailsData.success) {
            const assessmentReportFormula = formulaGradingReportData.data[0]
            let projectLogicV2 = batchDetailsData?.data[0]?.projectLogicV2
            const userIds = batchDetailsData.data.map(el => el.userid)
            var [
                channelPartnerSelfLearningReportData,
                channelPartnerProjectReportData,
                channelPartnerAssessmentReportData,
            ] = await Promise.all([
                assessmentReportFormula.weightage.selfLearning != 0 ? getchannelPartnerSelfLearningReport(params, formulaGradingReportData) : Promise.resolve({ success: false, data: [] }),
                assessmentReportFormula.weightage.project != 0 ? getChannelPartnerProjectReport(params, userIds, formulaGradingReportData, projectLogicV2) : Promise.resolve({ success: false, data: [] }),
                assessmentReportFormula.weightage.firstAssessment != 0 ? getChannelPartnerAssessmentReport(params, formulaGradingReportData) : Promise.resolve({ success: false, data: [] })
            ])
            if (channelPartnerSelfLearningReportData.success || channelPartnerProjectReportData.success || channelPartnerAssessmentReportData.success) {
                const channelPartnerReportArr = []
                batchDetailsData.data.forEach(learnerRow => {
                    var channelPartnerReportObj = {}
                    channelPartnerReportObj.userId = learnerRow.userid
                    channelPartnerReportObj.courseId = learnerRow.courseid
                    channelPartnerReportObj.batchId = learnerRow.batchid
                    channelPartnerReportObj.email = learnerRow.email
                    channelPartnerReportObj.learnerName = learnerRow.learnerName
                    channelPartnerReportObj.finalScore = 0
                    channelPartnerReportObj.gradePoint = 0
                    channelPartnerReportObj.gradeLetter = ''

                    channelPartnerReportObj.selfLearning = {
                        "score": 0,
                        "weightage": assessmentReportFormula.weightage.selfLearning,
                        "obtainedScore": 0,
                        "nosOfTopicCompleted": 0,
                        "totalNosOfTopics": 0,
                        "totalDurationSpent": 0,
                        "sumObtainedScorePercentage": 0
                    }
                    channelPartnerReportObj.project = {
                        score: 0,
                        weightage: assessmentReportFormula.weightage.project,
                        eachProject: []
                    }
                    channelPartnerReportObj.assessment = {
                        score: 0,
                        weightage: assessmentReportFormula.weightage.assessment,
                        eachAssessment: []
                    }

                    if (channelPartnerSelfLearningReportData.data.length > 0 && assessmentReportFormula.weightage.selfLearning != 0) {
                        let obj1 = channelPartnerSelfLearningReportData.data.find(el => el.userId == learnerRow.userid)
                        if (typeof obj1 != 'undefined') {
                            channelPartnerReportObj.selfLearning = {
                                score: parseFloat(obj1.score),
                                weightage: parseInt(obj1.weightage),
                                obtainedScore: parseFloat(obj1.score),
                                nosOfTopicCompleted: parseInt(obj1.nosOfTopicCompleted),
                                totalNosOfTopics: parseInt(obj1.totalNosOfTopics),
                                totalDurationSpent: parseInt(obj1.durationSpent),
                                sumObtainedScorePercentage: parseInt(obj1.sumObtainedScorePercentage),
                                topicDetails: obj1.topicDetails
                            }
                            channelPartnerReportObj.finalScore += parseFloat(obj1.score)
                        }
                    }
                    if (channelPartnerProjectReportData.data.length > 0 && assessmentReportFormula.weightage.project != 0) {
                        let obj5 = channelPartnerProjectReportData.data.find(el => el.userId == learnerRow.userid)
                        if (typeof obj5 != 'undefined') {
                            channelPartnerReportObj.project = {
                                score: parseFloat(obj5.score),
                                weightage: parseFloat(obj5.weightage),
                                eachProject: obj5.eachProject,
                            }
                            channelPartnerReportObj.finalScore += parseFloat(obj5.score)
                        }
                    }
                    if (channelPartnerAssessmentReportData.data.length > 0 && assessmentReportFormula.weightage.assessment != 0) {
                        let obj6 = channelPartnerAssessmentReportData.data.find(el => el.userId == learnerRow.userid)
                        if (typeof obj6 != 'undefined') {
                            channelPartnerReportObj.assessment = {
                                score: parseFloat(obj6.score),
                                weightage: parseInt(obj6.weightage),
                                eachAssessment: obj6.eachAssessment,
                            }
                            channelPartnerReportObj.finalScore += parseFloat(obj6.score)
                        }
                    }

                    const batchStartDate = batchDetailsData.data[0].batchstartdate
                    let gradeobj = getGradePointNdLetter(batchStartDate, channelPartnerReportObj.finalScore)
                    channelPartnerReportObj.gradePoint = gradeobj.gradePoint;
                    channelPartnerReportObj.gradeLetter = gradeobj.gradeLetter;
                    channelPartnerReportObj.finalScore = (channelPartnerReportObj.finalScore).toFixed(2)
                    channelPartnerReportArr.push(channelPartnerReportObj)
                })
                if (params.userid) {
                    await upsertChannelPartnerReport(params, channelPartnerReportArr[0])
                    const batchStartDate = batchDetailsData.data[0].batchstartdate
                    var gradeScoreNdPointDtl = await gradeScoreNdPointDetails(batchStartDate)
                    channelPartnerReportArr[0].gradeScoreNdPointDetails = gradeScoreNdPointDtl
                    return { success: true, data: channelPartnerReportArr[0] }
                } else {
                    const updateRes = await adminUpdateChannelPartner(params, channelPartnerReportArr)
                    return { success: updateRes.success, updateRes }
                }
            } else {
                return { success: false, message: "Error in card score calculation" }
            }

        } else {
            return { success: false, message: "Error in grading report" }
        }
    } catch (error) {
        error = (error.message) ? error.message : error
        return { success: false, message: error }
    }
}
// ESP courseType
async function getEspAdminReport(params) {
    try {
        var EspAssessmentReportData = await getEspAssessmentReport(params)
        if (EspAssessmentReportData.success) {
            var EspAssessmentReportArr = []
            for (let i = 0; i < EspAssessmentReportData.data.length; i++) {
                var eachAssessmentData = EspAssessmentReportData.data[i]
                //preAssessment
                var preAssesmentDetails = eachAssessmentData.assessments.find(el => el.assessmentType == 'Pre-assessment')
                if (typeof preAssesmentDetails != 'undefined') {
                    var preAssessment = {}
                    var matchedTopicObj = preAssesmentDetails.section.find(el => el.name == "Domain" && el.hasOwnProperty('topicDetails'))
                    preAssessment.totalMark = preAssesmentDetails.totalMark
                    preAssessment.markObtained = preAssesmentDetails.markObtained
                    preAssessment.percentage = preAssesmentDetails.percentage
                    preAssessment.attendanceStatus = preAssesmentDetails.attendanceStatus
                    preAssessment.domainName = matchedTopicObj.domainName
                    preAssessment.section = preAssesmentDetails.section
                    preAssessment.topicDetails = matchedTopicObj.topicDetails
                    //finalAssessment
                    var finalAssesmentDetails = eachAssessmentData.assessments.find(el => el.assessmentType == 'Final-assessment')
                    var finalAssessment = {}
                    if (typeof finalAssesmentDetails != 'undefined') {
                        var matchedTopicObj = finalAssesmentDetails.section.find(el => el.name == "Domain" && el.hasOwnProperty('topicDetails'))
                        finalAssessment.totalMark = finalAssesmentDetails.totalMark
                        finalAssessment.markObtained = finalAssesmentDetails.markObtained
                        finalAssessment.percentage = finalAssesmentDetails.percentage
                        finalAssessment.attendanceStatus = finalAssesmentDetails.attendanceStatus
                        finalAssessment.domainName = matchedTopicObj.domainName
                        finalAssessment.section = finalAssesmentDetails.section
                        finalAssessment.topicDetails = matchedTopicObj.topicDetails
                    } else {
                        finalAssessment.totalMark = 0
                        finalAssessment.markObtained = 0
                        finalAssessment.percentage = "-"
                        finalAssessment.attendanceStatus = "-"
                        finalAssessment.domainName = matchedTopicObj.domainName
                        finalAssessment.section = preAssesmentDetails.section.map(el => {
                            return {
                                ...el,
                                score: '-',
                                maxscore: el.maxscore,
                                percentage: '-'
                            }
                        })
                        finalAssessment.topicDetails = matchedTopicObj.topicDetails.map(el => {
                            return {
                                ...el,
                                score: '-',
                                maxscore: 0,
                                percentage: '-'
                            }
                        })
                    }
                    //comprehensive
                    var phases = ["Test1", "Test2", "Test3", "Test4", "Test5"];
                    var comprehensiveArr = []
                    phases.forEach((ph) => {
                        var getTestArr = eachAssessmentData.assessments.find(el => el.assessmentType == ph)
                        var result = {
                            "name": "Phase " + ph.slice(-1),
                            "attendanceStatus": getTestArr ? getTestArr.attendanceStatus : "-",
                            "percentage": getTestArr ? getTestArr.percentage : "-"
                        }
                        comprehensiveArr.push(result)
                    })
                    EspAssessmentReportArr.push({
                        learnerName: eachAssessmentData.learnerName,
                        email: eachAssessmentData.email,
                        domainName: matchedTopicObj.domainName ? matchedTopicObj.domainName : "-",
                        preAssessment: preAssessment,
                        comprehensive: comprehensiveArr,
                        finalAssessment: finalAssessment
                    })
                }
            }
            return {
                success: true, totalCount: EspAssessmentReportData.totalCount,
                data: EspAssessmentReportArr, message: "Data Found"
            }
        } else {
            return { success: false, message: "No Data Found" }
        }
    } catch (error) {
        error = (error.message) ? error.message : error
        return { success: false, message: error }
    }
}
module.exports = {
    VILTGradingReport,
    downloadAssessmentReport,
    // calculationGradingReport,
    getAllbatchData,
    // forumgrading,
    get_assessment_log_report,
    projectActivityGradingReport,
    // getCourseReportLearner,
    getGradingSelfLearningReport,
    getBatchDetails,
    UpdateAssessmentReport,
    // readEndDatebatchDetails,
    makeAuditcall,
    OverallGradingReport,
    UserGradingReport,
    batchcheck,
    APIVersion2_newGradingCalculation,
    APIVersion2_GroupByWeek,
    APIVersion2_CourseReportViewLearner,
    APIVersion2_getQueryResolutionReport,
    APIVersion2_removebatch,
    getFormulaGradingReport,
    getGradingSelfLearningReportApiRevamp,
    getBatchDetailsApiRevamp,
    getQueryResolutionReportApiRevamp,
    getModuleDetailsApiRevamp,
    updateAssessmentReportApiRevamp,
    projectActivityGradingReportApiRevamp,
    gradingCalculationApiRevamp,
    groupByWeekApiRevamp,
    getITCourseSelfLearningReport,
    getITCourseAttendanceReport,
    getITCourseAssignmentReport,
    getITCourseProjectReport,
    getITCourseAssessmentReport,
    getITCourseQuizReport,
    upsertItcourseAssessementReport,
    getGradePointNdLetter,
    adminUpdateItCourse,
    assessmentItCoursetData,
    getITCourseMidAssessmentReport,
    getCeProjectReport,
    getCeSelfLearningReport,
    getCeFirstAssessmentReport,
    getCeSecondAssessmentReport,
    getCeFinalAssessmentReport,
    upsertCoreEngineeringReport,
    adminUpdateCoreEngineering,
    getWeekElapsed,
    assessmentCoreEngineeringData,
    upsertSoftSkillsReport,
    adminUpdateSoftSkills,
    getSspreAssessmentReport,
    getSsMidAssessmentReport,
    getSsFinalAssessmentReport,
    assessmentSoftSkillsData,
    ITCoreEngpreAssessmentReport,
    gradeScoreNdPointDetails,
    overallChannelPartnerData,
    getChannelPartnerProjectReport,
    getChannelPartnerAssessmentReport,
    upsertChannelPartnerReport,
    adminUpdateChannelPartner,
    getchannelPartnerSelfLearningReport,
    getEspAssessmentReport,
    getAllValidBatchCourseUsers,
    getAdminSoftSkillsReport,
    getAdminCoreEngineeringReport,
    getAdminLearnerReport,
    getAdminChannelPartnerReport,
    getEspAdminReport
}
