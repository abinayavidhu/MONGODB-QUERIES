const invoke = require("../../lib/http/invoke");
var _ = require('underscore');
var axios = require('axios');
const tough = require('tough-cookie');
const loginservice = require("../login/login.service");

let getlearnerquiz = async (email,courseid) => {
    try {
            var query_1 = {
                database: 'user',
                model: 'surprise_test',
                docType: 1,
                query: [
                    {$match:{"user" : email,"course_id":courseid}},
                    {$addFields:{to_score:{$toInt:"$score_earned"}}},
                                    {$addFields:{ 
                                        "status": {
                                        "$cond": { 
                                          "if": { "$gt": [ "$to_score", 70] }, 
                                          "then": "Good",
                                          "else": {
                                            "$cond": {
                                              "if": { "$lte": ["$to_score", 30]}, 
                                              "then": "Poor", 
                                              "else":"Average"
                                            }
                                         }
                                        }
                                     }}},
                                {$addFields:{ 
                                        "color": {
                                        "$cond": { 
                                          "if": { "$eq": [ "$status", "Good"] }, 
                                          "then": "#49AE31",
                                          "else": {
                                            "$cond": {
                                              "if": { "$eq": ["$status", "Poor"]}, 
                                              "then": "#C02222", 
                                              "else":"#FFA800"
                                            }
                                         }
                                        }
                                     }}},
                                     {$addFields:{
                                        "start_date": { $substr: ["$start_date", 0, 10] },
                                        "end_date": { $substr: ["$end_date", 0, 10] }                                         
                                        }},  
                                   {$addFields:{
                                        "start_date": { $toDate:"$start_date" },
                                        "end_date": { $toDate: "$end_date" }                                         
                                        }}, 
                                    {$sort:{start_date:-1}}, 
               { "$addFields": {
                   "start_date": { 
                       "$dateToString": { 
                           "format": "%d/%m/%Y", 
                           "date": "$start_date",
                           "timezone": "GMT"
                       } 
                   },
                  "end_date": { 
                       "$dateToString": { 
                           "format": "%d/%m/%Y", 
                           "date": "$end_date",
                           "timezone": "GMT"
                       } 
                   }
               } },
                    {$project:{
                        _id:0,
                        quiz_name:1,
                        start_date:1,
                        end_date:1,
                        no_of_question:"$no_of_question",
                        correct_answer:"$points_earned",
                        score:"$score_earned",
                        status:1,
                        color:1
                        }}
                    ]
            };
            let chart_1 = await invoke.makeHttpCall("post", "aggregateData", query_1);
            if (chart_1.data.length > 0) {
                var query_2 = {
                    database: 'user',
                    model: 'surprise_test',
                    docType: 1,
                    query: [
                        {$match:{"user" : email,"course_id":courseid}},
                        {$addFields:{
                            "start_date": { $substr: ["$start_date", 0, 10] }                                       
                            }},  
                       {$addFields:{
                            "start_date": { $toDate:"$start_date" }                                       
                            }}, 
            {$group:{
                _id:{user:"$user",quiz_name:"$quiz_name",batchid:"$batchid",score_earned:"$score_earned",points_earned:"$points_earned",
                    max_point:"$max_point",max_score:"$max_score",start_date:"$start_date"}
                }},
                {$addFields:{to_score:{$toInt:"$_id.score_earned"}}},
                {$sort:{'_id.start_date':-1}},
       { "$addFields": {
               "start_date": { 
                   "$dateToString": { 
                       "format": "%d/%m/%Y", 
                       "date": "$_id.start_date",
                       "timezone": "GMT"
                   } 
               }
           } },
                {$addFields:{ 
                            "color": {
                            "$cond": { 
                              "if": { "$gt": [ "$to_score", 70] }, 
                              "then": "#49AE31",
                              "else": {
                                "$cond": {
                                  "if": { "$lte": ["$to_score", 30]}, 
                                  "then": "#C02222", 
                                  "else":"#FFA800"
                                }
                             }
                            }
                         }}},
            {$project:{
                _id:0,
                user:"$_id.user",
                start_date:1,
                quiz_name:"$_id.quiz_name",
                batchid:"$_id.batchid",
                score_earned:"$_id.score_earned",
                points_earned:"$_id.points_earned",
                max_score:"$_id.max_score",
                max_point:"$_id.max_point",
                color:1
                }}  
                ]
                };
                let chart_2 = await invoke.makeHttpCall("post", "aggregateData", query_2);
                var query_3 = {
                    database: 'user',
                    model: 'surprise_test',
                    docType: 1,
                    query: [
                            {$match:{"user" : email,"course_id":courseid}},
                            {$addFields:{to_score:{$toInt:"$score_earned"}}},
                            {$group:{
                                _id:"$batchid",
                                to_score:{$sum:"$to_score"},
                                count:{$sum:1}
                                }},
                                      {$addFields: {percent:{$cond: [{ $gt: ["$to_score", 0] },
                                                        { $divide: ["$to_score","$count"] }, 0]}}},
                            {$addFields:{ 
                                "color": {
                                "$cond": { 
                                    "if": { "$gt": [ "$percent", 70] }, 
                                    "then": "#49AE31",
                                    "else": {
                                    "$cond": {
                                        "if": { "$lte": ["$percent", 30]}, 
                                        "then": "#C02222", 
                                        "else":"#FFA800"
                                    }
                                    }
                                }
                                }}},
                                { $project: {
                                        to_score:1,
                                        count:1,
                                        percent:{$round:["$percent",0]},
                                        color:1
                                     } }                                                          
                            ]
                };
                let chart_3 = await invoke.makeHttpCall("post", "aggregateData", query_3);
                return {table_chart:chart_1.data,bar_chart:chart_2.data,doughnut_chart:chart_3.data[0]};
            }else{
                return {table_chart:[],bar_chart:[],doughnut_chart:[]};
            }     
    }
    catch (err) {
        if (err.code) {
            return err.code;
        }else {
            return { status: false };
        }
    }
};

let quiz_score_sync = async (data) => {
    try {
        let topics_data;
        let UserJson = [];
        var emailArray = [];
        var batchid,course_id;
        var email = [];
        var postdata = {
            database: 'user',
            model: 'nodebb_configuration',
            docType: 0,
            query: {is_active : true}
        };
        let responsedata = await invoke.makeHttpCall("post", "readData", postdata);

            let cookieJar = new tough.CookieJar();
            let instance = await axios.create({
            jar:cookieJar,
            withCredentials: true                
            });
            instance.defaults.headers['Content-Type'] = "application/json";
            instance.defaults.headers['Accept'] = "*/*";
            instance.defaults.headers['Connection'] = "keep-alive";
            instance.defaults.headers['Accept-Encoding'] = "gzip, deflate, br";
            instance.defaults.headers['Authorization'] = responsedata.data.quiz_wp.Authorization;

            var quiz_wp_res = await instance.get(responsedata.data.quiz_wp.score_link+data);
        if(quiz_wp_res.data.length != 0){
            quiz_wp_res.data = quiz_wp_res.data.filter(el=> el.user != null)
            if(quiz_wp_res.data.length != 0){
            var updatequizdetails = {
                database: 'user',
                model: 'surprise_test',
                docType: 1,
                query: quiz_wp_res.data
            }
            const quiz_res = await invoke.makeHttpCall("post", "insertMany", updatequizdetails);
            if(quiz_res.data.length != 0){
                for (const iterator of quiz_wp_res.data) {
                    if(parseInt(iterator.score_earned) < 60 ){
                        batchid = iterator.batchid;
                        course_id = iterator.course_id;
                        email.push(iterator.email)
                    }
                }
                var gettopics = {
                    database: 'course',
                    model: 'activity_details',
                    docType: 1,
                    query: [
                        {$match:{"batchid" : batchid,"courseid" : course_id,"moduledetails.topicdetails.quiz_id": data.toString()}},
                        {$unwind:"$moduledetails"},
                        {$unwind:"$moduledetails.topicdetails"},
                        {$match:{"moduledetails.topicdetails.quiz_id":data.toString()}},
                        {$project:{_id:0,topics:"$moduledetails.topicdetails.topics",coursename:1,startdate:"$moduledetails.topicdetails.startdate",
                        enddate:"$moduledetails.topicdetails.enddate"}}
                        ]
                };
                topics_data = await invoke.makeHttpCall("post", "aggregateData", gettopics);
                if(email.length != 0){
                    var getplayerdata = {
                        database: 'user',
                        model: 'users_v2',
                        docType: 1,
                        query: [
                            {$match:{"emailObject.email":{$in:email}}},
                            {$lookup: {
                                from: "player_topic_dtl",
                                let: { batchid: batchid,courseid: course_id,
                                    userid:"$user_id",topic_name: topics_data.data[0].topics},
                                pipeline: [{$match:{
                                             $expr:{$and:[
                                                 { $eq: ["$batchid", "$$batchid"] },
                                                 { $eq: ["$course_id", "$$courseid"] },
                                                 { $eq: ["$user_id", "$$userid"] },
                                                 { $in: ["$topic.topic_name", "$$topic_name"] }
                                                 ]}
                                             }},
                                             {$addFields:{"topic.learnagain":true}},
                                             {$project:{__v:0}}
                                ],
                                as: "player_topics"}},
                               {$project:{player_topics:1,user_id:1}},
                               {$unwind:{path:"$player_topics",preserveNullAndEmptyArrays:true}},
                               {$group:{ _id:"",topic_dtl:{$push:"$player_topics"},user_id:{$addToSet:"$user_id"}}}
                            ]
                    };
                    let updated_data = await invoke.makeHttpCall("post", "aggregateData", getplayerdata);
                    let topic_dtls = [];
                    for (const topic_iterator of updated_data.data[0].topic_dtl) {
                        let obj = {}
                        obj.updateOne = {}
                        obj.updateOne.filter = { "batchid": topic_iterator.batchid,"user_id": topic_iterator.user_id,
                            "course_id": topic_iterator.course_id,"module_id": topic_iterator.module_id,
                            "topic.topic_name":topic_iterator.topic.topic_name,"topic.id":topic_iterator.topic.id }
                        obj.updateOne.update = {
                            "$set": {"topic.learnagain":true}
                        }
                        topic_dtls.push(obj)
                    }
                    var updateModuleDetails = {
                        database: 'user',
                        model: 'player_topic_dtl',
                        docType: 1,
                        query: topic_dtls
                    }
                    
                    const update_player_topic = await invoke.makeHttpCall("post", "bulkUpdateByisRelevant", updateModuleDetails);
                    if(update_player_topic.data.nModified != 0 ){
                        var audit_request = {
                            api_request_url: "/syncquizscore",
                            api_call_request: topic_dtls,
                            api_call_event: "Nudging player topic updated event(success scenario)",
                            module_name: "User Module"
                          }
                        await loginservice.makeauditcall(audit_request);
                          for (const iterate_user of updated_data.data[0].user_id) {
                            let JSONData = {
                                userType : 'learner',
                                notificationType : 'Nudging Notification',
                                notificationMessage : ' You have been suggested to learn again certain topics from the course ' + "'" + topics_data.data[0].coursename + "'." + 'To know more details, kindly refer your email.',
                                notifiedStatus : false,
                                userId : iterate_user
                            }
                            UserJson.push(JSONData)
                            let sendJSON = {
                                name: "",
                                user_id: iterate_user,
                                batch_name: batchid,
                                course_name: topics_data.data[0].coursename,
                                topic_name: topics_data.data[0].topics,
                                startdate: topics_data.data[0].startdate,
                                enddate: topics_data.data[0].enddate,
                                support_link: "https://www.larsentoubro.com",
                                email: "",
                                domain: "LXP",
                                assignment_type: "nudging",
                                orgType : 'collegeconnect'
                            };
                            emailArray.push(sendJSON)  
                          }

                    }else{
                        var audit_request = {
                            api_request_url: "/syncquizscore",
                            api_call_request: topic_dtls,
                            api_call_event: "Nudging player topic updated event(failure scenario)",
                            module_name: "User Module"
                          }
                        await loginservice.makeauditcall(audit_request); 
                    }
                }
                if(UserJson.length != 0){
                      await invoke.NotifyCall("post", "insertNotifications", UserJson);
                }
                if(emailArray.length != 0){
                      await invoke.NotifyCall("post", "asktoResubmitEmail", emailArray);
                }            
                return {success:true,data:"Record Inserted Successfully"}; 
            }else{
                return {success:false,data:"No Data Found"};
            }
        }else{
            console.log("Null record found")
            return {success:false,data:"No Data Found"};
        }
        }else{
            return {success:false,data:"No Data Found"};
        }
    } catch (error) {
        
        if(error.response.data.code = 11000){
             return{success:true,data:"Record Inserted Successfully"}
        }else{
           return {success:false,data:error.response.data};
        }
    }
};  

let getquizscore = async (data) => {
    try {
            var getquizdetails = {
                database: 'user',
                model: 'surprise_test',
                docType: 1,
                query: {quiz_id:data}
            }
            const quiz_res = await invoke.makeHttpCall("post", "readData", getquizdetails);
            if(quiz_res.data.length != 0){
                return {success:true,data:quiz_res.data,message:"Data Found"}; 
            }else{
                return {success:false,data:[],message:"No Data Found"};
            }         
    } catch (error) {
           return {success:false,data:error};
    }
};

let getActivities_1 = async (data) =>{
    // 1 st query to get Assignment,perform,project
    var level1Query = {
        database: 'user',
        model: 'user_uploaded_doc',
        docType: 1,
        query: [
            { $match: { user_id: data.userId } },
            {
                "$addFields": {
                    "performActivity": { $ifNull: ["$performActivity", []] },
                    "projectActivity": { $ifNull: ["$projectActivity", []] },
                    "labActivity": { $ifNull: ["$labActivity", []] },
                    "files": { $ifNull: ["$files", []] }
                }
            },
            {
                $set: {
                    "projectActivity.activityType": "Project", "performActivity.activityType": "Perform", "files.activityType": "Assignment",
                    "labActivity.activityType": "Lab practicals"
                }
            },
            {
                $project: {
                    _id: "$_id",
                    user_id: "$user_id",
                    activities: { $setUnion: ["$files", "$projectActivity", "$performActivity", "$labActivity"] }
                }
            },
            { $unwind: "$activities" },
            { $match: { "activities.course_id": { $in: data.courseIds }, "activities.batchid": { $in: data.batchIds }, "activities.userActivityType": { $ne: "wecp-lab" } } },
            {
                "$addFields": {
                    "Status": {
                        "$cond": {
                            "if": {
                                "$or": [{ "$eq": ["$activities.grade_status", "Evaluated"] }, { "$eq": ["$activities.submit_status", "graded"] }]
                            },
                            "then": "completed",
                            "else": "notcompleted"
                        }
                    }
                }
            },
            {
                $project: {
                    _id: 0,
                    activityType: "$activities.activityType",
                    courseId: "$activities.course_id",
                    moduleName: "$activities.module_id",
                    topicName: "$activities.topic_id",
                    activityName: "$activities.activityname",
                    activityStartDate: '$activities.activitystartdate',
                    activityEndDate: '$activities.activityenddate',
                    completionStatus: "$Status"
                }
            }
        ]
    };
    var level1Data = await invoke.makeHttpCall("post", "aggregateData", level1Query);
    return level1Data
}

let getActivities_2 = async (data) =>{
     //2nd Query area - "Live Classroom", "Recorded", "Quiz", "Self Learning"
    var level2Query = {
        database: 'course',
        model: 'batch_details',
        docType: 1,
        query: [
            { $match: { "batchid": { $in: data.batchIds } } },
            { $unwind: "$user_details" },
            { $match: { "user_details.id": data.userId } },
            {
                $addFields: {
                    'email': '$user_details.email'
                }
            },
            {
                '$lookup': {
                    'from': 'activity_details',
                    'localField': 'batchid',
                    'foreignField': 'batchid',
                    'as': 'result'
                }
            },
            { $unwind: "$result" },
            { $unwind: "$result.moduledetails" },
            { $unwind: "$result.moduledetails.topicdetails" },
            { $match: { "result.moduledetails.topicdetails.status": "true" } },
            { $match: { "result.moduledetails.topicdetails.courseid": { $in: data.courseIds } } },
            { $match: { "result.moduledetails.topicdetails.activitytype": { $in: ["Live Classroom", "Recorded", "Quiz", "Self Learning"] } } },
            {
                $addFields: {
                    "Status": {
                        "$cond": {
                            "if": {
                                "$gt": [
                                    "$result.moduledetails.topicdetails.enddate", new Date()
                                ]
                            },
                            "then": "notcompleted",
                            "else": "completed"
                        }
                    }
                }
            },
            {
                $project: {
                    _id: 0,
                    activityType: "$result.moduledetails.topicdetails.activitytype",
                    courseId: "$result.moduledetails.topicdetails.courseid",
                    moduleName: "$result.moduledetails.modulename",
                    topicName: "$result.moduledetails.topicdetails.topicname",
                    activityName: "$result.moduledetails.topicdetails.activityname",
                    activityStartDate: "$result.moduledetails.topicdetails.startdate",
                    activityEndDate: "$result.moduledetails.topicdetails.enddate",
                    completionStatus: "$Status",
                    quizId: "$result.moduledetails.topicdetails.quiz_id",
                    attendencedetails: "$result.moduledetails.topicdetails.attendencedetails",
                    email: 1
                }
            }]
    }
    var level2Data = await invoke.makeHttpCall("post", "aggregateData", level2Query);
    return level2Data
}
let getActivities_3 = async (data) =>{
     //3rd Query area
    var level3Query = {
        database: 'user',
        model: 'assessment_schedule',
        docType: 1,
        query: [
            {
                "$match": {
                    "course_id": { $in: data.courseIds },
                    "batch_id": { $in: data.batchIds },
                    "test_type": { $in: ["Test1", "Test2", "Test3"] }
                }
            },
            {
                "$unwind": "$learner_details"
            },
            {
                "$match": {
                    "learner_details.user_id": data.userId
                }
            },
            {
                "$addFields": {
                    "Status": {
                        "$cond": {
                            "if": {
                                "$eq": [
                                    "$learner_details.test_status",
                                    "completed"
                                ]
                            },
                            "then": "completed",
                            "else": "notcompleted"
                        }
                    }
                }
            },
            {
                "$addFields": {
                    "testType": {
                        "$cond": {
                            "if": {
                                "$eq": ["$test_type", "Test1"]
                            },
                            "then": "Internal Test 1",
                            "else": {
                                "$cond": {
                                    "if": {
                                        "$eq": ["$test_type", "Test2"]
                                    },
                                    "then": "Internal Test 2",
                                    "else": {
                                        "$cond": {
                                            "if": {
                                                "$eq": ["$test_type", "Test3"]
                                            },
                                            "then": "Final Test",
                                            "else": ""
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            },
            {
                "$project": {
                    "_id": 0,
                    "activityType": "Assessment Schedule",
                    "courseId": "$course_id",
                    "moduleName": "",
                    "topicName": "",
                    "activityName": "$testType",
                    "activityStartDate": '$startdate',
                    "activityEndDate": '$enddate',
                    "completionStatus": "$Status"

                }
            }
        ]
    }
    var level3Data = await invoke.makeHttpCall("post", "aggregateData", level3Query);
    return level3Data
}
//TrackWiselearnerPath
let learnerTrackInfoData = async (data) => {
    try {
        var coursenames = new Set();
        var courseIds = new Set();
        var batchIds = new Set();
        data.trackDetails.forEach((detailData) => {
            coursenames.add(detailData.coursename);
            courseIds.add(detailData.courseId);
            batchIds.add(detailData.batchId);
        });
        coursenames = [...coursenames];
        courseIds = [...courseIds];
        batchIds = [...batchIds];
        let dataCourse = []
        data.courseIds = courseIds
        data.batchIds = batchIds
        let levelRes_1 = await getActivities_1(data)
        if (levelRes_1 && levelRes_1.data && levelRes_1.data.length != 0) {
            dataCourse = [...dataCourse, ...levelRes_1.data]
        }
        let levelRes_2 = await getActivities_2(data)
        if (levelRes_2 && levelRes_2.data && levelRes_2.data.length != 0) {
            // code for getting status for Quiz
            let quizData;
            let quizDoc = levelRes_2.data.filter(ele => ele.activityType === "Quiz")
            if (quizDoc.length) {
                for (const quizobj of quizDoc) {
                    quizData = await getQuizStatusTrack(data, quizobj)
                    if (quizData && quizData.success && quizData.data.length) {
                        quizobj.completionStatus = 'completed'
                    } else {
                        quizobj.completionStatus = 'notcompleted'
                    }
                }
            }
            // code for getting status for Live Classroom
            let liveDoc = levelRes_2.data.filter(ele => ele.activityType === "Live Classroom")
            if (liveDoc.length) {
                liveDoc.map(ele => {
                    let AObj = ele.attendencedetails && ele.attendencedetails.filter(elem => elem.UserId === data.userId)
                    if (AObj != undefined && AObj.length) {
                        ele.completionStatus = (AObj[0].Attendence === 'Yes' || AObj[0].Attendence === 'yes') ? 'completed' : 'notcompleted'
                    } else {
                        ele.completionStatus = 'notcompleted'
                    }
                    delete ele.attendencedetails
                })
            }
            dataCourse = [...dataCourse, ...levelRes_2.data]
        }
        let levelRes_3 = await getActivities_3(data)
        if (levelRes_3 && levelRes_3.data && levelRes_3.data.length != 0) {
            dataCourse = [...dataCourse, ...levelRes_3.data]
        }
        //4th Query for Getting Course Name & Image
        var level4Query = {
            database: 'course',
            model: 'courses',
            docType: 1,
            query: [
                {
                    $match: {
                        course_id: { $in: data.courseIds },
                        is_active: true
                    }
                }, {
                    $project: {
                        _id: 0,
                        courseimage: '$course_img_url',
                        courseId: '$course_id',
                        coursename: '$course_name'
                    }
                }
            ]
        }
        var levelRes_4 = await invoke.makeHttpCall("post", "aggregateData", level4Query);
        var courseStatus = await getCourseStatus(data);
        if (levelRes_4 && levelRes_4.data && levelRes_4.data.length) {
            const statusMap = courseStatus.data.reduce((map, entry) => {
                map[entry.course_id] = entry.status;
                return map;
            }, {});
            levelRes_4.data.forEach(item => {
                const matchedCourses = dataCourse.filter(track => track.courseId === item.courseId);
                item.activityDetails = matchedCourses;
                const statusCheck = dataCourse.some(track => track.completionStatus === 'notcompleted');
                item.completionStatus = statusCheck ? 'notcompleted' : 'completed';
            });
            levelRes_4.data.forEach(course => {
                const status = statusMap[course.courseId];
                if(status != 'completed'){
                    if(course.activityDetails.length){
                        const anyNotCompleted = course.activityDetails.some(activity => activity.completionStatus === 'notcompleted');
                        course.completionStatus = anyNotCompleted ? 'notcompleted' : 'completed';
                    }else{
                        course.completionStatus = 'notcompleted'
                    }
                }else{
                    if(course.activityDetails.length){
                        const allCompleted = course.activityDetails.every(activity => activity.completionStatus === 'completed');
                        course.completionStatus = allCompleted ? 'completed' : 'notcompleted';
                    }else{
                         course.completionStatus = 'completed'
                    }
                   
                }

            });
        
            return { success: true, data: levelRes_4.data, message: "Fetched data successfully" };
        } else {
            return { success: false, data: [], message: "No Data found" };
        }
    } catch (error) {
        error = (error.message) ? error.message : error
        return { success: false, error: error }
    }
}
let getQuizStatusTrack = async(params, quizobj)=>{
    try{
        console.log("getQuizStatusTrack")
        var queryQuiz = {
            database: 'user',
            model: 'surprise_test',
            docType: 1,
            query: { email: quizobj.email, course_id: params.courseId, batchid: params.batchId, quiz_id:quizobj.quizId }
        }
        var getRes = await invoke.makeHttpCall("post", "readData", queryQuiz);
        if (getRes && getRes.data && getRes.data.length != 0) {
            return {success: true, data: getRes.data}
        } else {
            return {success: false, data: []}
        }
    }catch(error){
        error = (error.message) ? error.message : error
        return { success: false, error: error }
    }
}

let learnerProgressStatusData = async (data) => {
    try {

        var learnerProgressData = {
            database: 'user',
            model: 'users_v2',
            docType: 1,
            query: [
                { $match: { "emailObject.email": data.userEmail } },
                {
                    $lookup:
                    {
                        from: 'player_module_dtl',
                        localField: 'user_id',
                        foreignField: 'user_id',
                        as: 'CourseData'
                    }
                },
                { $unwind: "$CourseData" },
                {
                    $project:
                    {
                        _id: 0,
                        courseName: "$CourseData.course_name",
                        coursePercentage: "$CourseData.course_percentage",
                        courseId: '$CourseData.course_id'
                    }
                }
            ]

        }
        var getProgressData = await invoke.makeHttpCall("post", "aggregateData", learnerProgressData);
        if (getProgressData.data && getProgressData.data.length > 0) {
            var courseIds = getProgressData.data.map(el => el.courseId)
            var getImgUrl = await getImgUrlData(courseIds)
            if (getImgUrl.data && getImgUrl.data.length > 0) {
                getProgressData.data.forEach(progressData => {
                    const imgURL = getImgUrl.data.find(urlData => progressData.courseName == urlData.course_name);
                    if (imgURL) {
                        progressData.courseImgUrl = imgURL.course_img_url
                    }
                });
            }
            return { success: true, data: getProgressData.data, message: "Fetched data successfully" }
        }
        else {
            return { success: false, message: "No Data found" }
        }
    } catch (error) {
        error = (error.message) ? error.message : error
        return { success: false, error: error }
    }
}
let getImgUrlData = async (courseIds) => {
    try {
        var postData = {
            database: 'course',
            model: 'courses',
            docType: 1,
            query: [
                { $match: { "course_id": { $in: courseIds } } },
                {
                    $project: {
                        _id: 0,
                        course_name: 1,
                        course_img_url: 1
                    }
                }
            ]
        }
        var responseData = await invoke.makeHttpCall("post", "aggregateData", postData)
        if (responseData && responseData.data.length > 0) {
            return { success: true, data: responseData.data }
        }
        else {
            return { success: false, data: [] }
        }
    }
    catch (error) {
        error = error.message ? error.message : error
        return { success: false, message: error }
    }
};
let getCourseStatus = async (params) => {
    try {
        var postdata = {
            database: 'user',
            model: 'player_module_dtl',
            docType: 1,
            query: [{
                $match: {
                    user_id: params.userId
                }

            },
            {
                $project: {
                    user_id: 1,
                    course_id: 1,
                    batchid: 1,
                    status: 1,
                }
            }
            ]
        };

        let responsedata = await invoke.makeHttpCall("post", "aggregateData", postdata);
        if (responsedata && responsedata.data && responsedata.data.length) {
            return { success: true, data: responsedata.data };
        } else {
            return { success: false, data: [] };
        }
    } catch (error) {
        error = error.message ? error.message : error
        return { success: false, message: error }
    }
};
module.exports = {
    getlearnerquiz,
    quiz_score_sync,
    getquizscore,
    learnerTrackInfoData,
    learnerProgressStatusData,
    getImgUrlData,
    getQuizStatusTrack,
    getActivities_1,
    getActivities_2,
    getActivities_3
}