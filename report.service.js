const invoke = require("../../lib/http/invoke");
var _ = require('lodash')
var asyncLoop = require('node-async-loop');
var moment = require('moment');

//----  course details from player status-------

let getbatchInfo = async (params) => {
  try {
    // searchval = params.searchvalue?params.searchvalue:"";
    searchval = "";
    if (params.searchFilter!="undefined" && params.hasOwnProperty('searchFilter') && params.searchFilter != ""){
      searchval = params.searchFilter.learnerName
    }
    let readData = {
      database: 'course',
      model: 'batch_details',
      docType: 1,
      query:[
        {
          '$match': {
            'batchid': params.batchId
          }
        }, {
          '$unwind': {
            'path': '$user_details'
          }
        }, {
          '$match': {
            'user_details.name': {
              '$regex': searchval, 
              '$options': 'i'
            }
          }
        }, {
          '$group': {
            '_id': {
              'batchid': '$batchid'
            }, 
            'userIds': {
              '$push': '$user_details.id'
            }
          }
        }
      ]
    }
    
    let matchResponse = await invoke.makeHttpCall("post", "aggregateData", readData);
    // if(matchResponse && matchResponse.data && matchResponse.data.length==0){
    //   readData = {
    //     database: 'course',
    //     model: 'batch_details',
    //     docType: 1,
    //     query:[
    //       {
    //         '$match': {
    //           'batchid': params.batchId
    //         }
    //       },{
    //         '$project': {
    //           'userIds': '$user_details.id'
    //         }
    //       }
    //     ]
    //   }
    //   matchResponse = await invoke.makeHttpCall("post", "aggregateData", readData);
    //   return { success: false, message: matchResponse.data }
    // }
    if (matchResponse && matchResponse.data && matchResponse.data.length) {
      return { success: true, message: matchResponse.data };
    } else {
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
let getModuleAndTopicName = async (params) => {
  try {
    let matchData = {
      database: 'wca',
      model: 'module_details',
      docType: 1,
      query: [
        { $match: { courseid: params.courseId } }
      ]
    }
    let matchResponse = await invoke.makeHttpCall("post", "aggregateData", matchData);
    if (matchResponse && matchResponse.data && matchResponse.data.length > 0) {
      return { success: true, message: matchResponse.data };
    } else {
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
let getdataCount = async (params, batchResponse) => {
  try {
    let readData = {
      database: 'user',
      model: 'player_module_dtl',
      docType: 1,
      query: [{ $match: { "course_id": params.courseId, "batchid": params.batchId } },
                {
                  $group: {
                    _id: "",
                    "YettosubmitCount": { $sum: { $cond: [{ $eq: ["$status", "start"] }, 1, 0] } },
                    "SuspendCount": { $sum: { $cond: [{ $eq: ["$status", "suspend"] }, 1, 0] } },
                    "Inprogress": { $sum: { $cond: [{ $eq: ["$status", "incomplete"] }, 1, 0] } },
                    "CompletedCount": { $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] } },
                    "LearnerCount": { "$sum": 1 }
                  }
                }
        ]
    }
    let matchResponse = await invoke.makeHttpCall("post", "aggregateData", readData);
    if (matchResponse && matchResponse.data && matchResponse.data.length) {
      return { success: true, message: matchResponse.data };
    } else {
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

let getCourseDetails = async (params, batchResponse,value) => {
  try {
    let matchJson;
    let matchJson1;
    let matchquery;
    let matchData
    if (value == 'Names') {
      matchquery = [
        {
          '$match': {
            'batchid': params.batchId, 
            'courseid': params.courseId
          }
        }, {
          '$unwind': {
            'path': '$moduledetails', 
            'preserveNullAndEmptyArrays': true
          }
        }, {
          '$unwind': {
            'path': '$moduledetails.topicdetails', 
            'preserveNullAndEmptyArrays': true
          }
        }, {
          '$addFields': {
            'moduleName': '', 
            'topicName': ''
          }
        }, {
          '$project': {
            'moduleName': '$moduledetails.modulename', 
            'topicName': '$moduledetails.topicdetails.topicname'
          }
        }
      ]
      matchData = {
        database: 'course',
        model: 'activity_details',
        docType: 1,
        query: matchquery
      }
    } 
    if(value == "values"){
        matchJson = {"user_id": { $in: batchResponse.userIds },"course_id": params.courseId,"batchid":params.batchid }
        searchJson = {"user_id": { $in: batchResponse.userIds },"course_id": params.courseId,"batchid":params.batchid, "user_name":params.userName }
        // matchJson1 = { "course_id": params.courseId}
        matchData = {
          database: 'user',
          model: 'player_module_dtl',
          docType: 1,
          query: [
            { $match: matchJson },
            { $unwind: { path: "$module", preserveNullAndEmptyArrays: true } },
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
                        estimated_time:"$topic.estimated_time",
                        knowledge_data:"$topic.knowledge_data",
                        progress_measure:"$topic.progress_measure"
                    }}
                ],
                as: "topic_dtl"}}, 
            {$group:{
                _id:{    
                "user_name" : "$emailDetails.full_name",
                "user_id" : "$emailDetails.user_id",
                "Emailid" : "$emailDetails.emailObject.email",
                "course_name" : "$course_name",
                "feedback_status" : "$feedback_status",
                "course_percentage" : "$course_percentage",
                "status" : "$status",
                "location" : "$location",
                "course_id" : "$course_id",
                "updated_on" : "$updated_on",
                "startCourseTimeStamp" : "$startCourseTimeStamp",
                "endCourseTimeStamp" : "$endCourseTimeStamp",
                "lastTopic" : "$lastTopic",
                "version" : "$version",
                "topicIndex" : "$topicIndex",
                "moduleIndex" : "$moduleIndex",
                "resume_topic" : "$resume_topic"
              },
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
                "Username":"$_id.user_name",
                "Userid":"$_id.user_id",
                "Emailid":"$_id.Emailid",
                "course_id":"$_id.course_id",
                "course_name":"$_id.course_name",
                "feedback_status" : "$_id.feedback_status",
                "course_percentage" : "$_id.course_percentage",
                "status" : "$_id.status",
                "location" : "$_id.location",
                "updated_on" : "$_id.updated_on",
                "startCourseTimeStamp" : "$_id.startCourseTimeStamp",
                "endCourseTimeStamp" : "$_id.endCourseTimeStamp",
                "lastTopic" : "$_id.lastTopic",
                "version" : "$_id.version",
                "topicIndex" : "$_id.topicIndex",
                "moduleIndex" : "$_id.moduleIndex",
                "resume_topic" : "$_id.resume_topic",
                module:1
            }},
            // {
            //   '$sort': {
            //     'Username': 1
            //   }
            // }, {
            //   '$skip': 1
            // }, {
            //   '$limit': 10
            // }
            ]
        }
    }


    let matchResponse = await invoke.makeHttpCall("post", "aggregateData", matchData);

    if (matchResponse && matchResponse.data && matchResponse.data.length) {
      return { success: true, message: matchResponse.data };
    } else {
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
let getactivityDetails = async (params) => {
  try {
    let readData = {
      database: 'user',
      model: 'user_uploaded_doc',
      docType: 1,
      query: [
        { $match: { "user_id":{ $in: params.userId} } },
        {
          $group: {
            _id: "$user_id",
            "projectactivity": { "$addToSet": "$projectActivity" },
            "performactivity": { "$addToSet": "$performActivity" },
            "assignment": { "$addToSet": "$files" },
          }
        },
        { $match: { projectactivity: { $exists: true }, performactivity: { $exists: true }, assignment: { $exists: true } } },
        { $unwind: { path: "$performactivity", preserveNullAndEmptyArrays: true } },
        { $unwind: { path: "$projectactivity", preserveNullAndEmptyArrays: true } },
        { $unwind: { path: "$assignment", preserveNullAndEmptyArrays: true } }
      ]
    }
    let matchResponse = await invoke.makeHttpCall("post", "aggregateData", readData);
    if (matchResponse && matchResponse.data && matchResponse.data.length) {
      return { success: true, message: matchResponse.data };
    } else {
      return { success: false, message: [] };
    }
  } catch (error) {
    if (error && error.code == 'ECONNREFUSED') {
      return { success: false, message: 'Dataservice not running' }
    } else {
      return { success: false, message: error }
    }

  }
}

let getBatchDetails = async (params) => {
  try {

    let readData = {
      database: 'course',
      model: 'batch_details',
      docType: 1,
      query: [{ $match: { "batchid": params.batchid } },
      // { $unwind: "$course_details" },
      { $unwind: "$user_details" },
      {
        $project: {
          // "CourseDetails":"$course_details",
          "Userdetails": "$user_details",
        }
      }]
    }
    let matchResponse = await invoke.makeHttpCall("post", "aggregateData", readData);

    if (matchResponse && matchResponse.data && matchResponse.data.length) {
      return { success: true, message: matchResponse.data };
    } else {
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
let getBatchCourseDetails = async (params) => {
  try {

    let readData = {
      database: 'course',
      model: 'batch_details',
      docType: 1,
      query: [{ $match: { "batchid": params.batchid } },
      { $unwind: "$course_details" },
      { $unwind: "$user_details" },
      { $match: { "course_details.course_division": { $not:{ $eq:"stepenglish"}}}},
      {
        $project: {
          "CourseDetails": "$course_details",
          "Userdetails": "$user_details",
        }
      }]
    }
    let matchResponse = await invoke.makeHttpCall("post", "aggregateData", readData);
    if (matchResponse && matchResponse.data && matchResponse.data.length) {
      return { success: true, message: matchResponse.data };
    } else {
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
/* Live ClassRoom API Call starts */
let getliveClassroomReport = async (data, date) => {
  try {

    var querydata = [{
      "batchid": data.batchid
    }, {
      "courseid": data.courseid
    }];
    var postdata = {
      database: 'course',
      model: 'activity_details',
      docType: 1,
      query: [

        {
          $match: {
            $and: querydata
          }
        },
        {
          $lookup: {
            from: "batch_details",
            localField: "batchid",
            foreignField: "batchid",
            as: "user_details"
          }
        },
        {
          $unwind: "$user_details"
        },
        {
          $unwind: "$moduledetails"
        }, {
          $unwind: "$moduledetails.topicdetails"
        }, {
          $match: {
            "moduledetails.topicdetails.activitytype": "Live Classroom"
          }
        },
        {
          $addFields: {

            "Status": {
              "$cond": {
                "if": {
                  "$gt": ["$moduledetails.topicdetails.startdate",
                    date
                  ]
                },
                "then": "Up Coming",
                "else": {
                  "$cond": {
                    "if": {
                      "$lt": ["$moduledetails.topicdetails.enddate",
                        date
                      ]
                    },
                    "then": "Completed",
                    "else": "On going"
                  }
                }
              }
            }
          }
        },
        {
          $project: {
            "batchid": "$batchid",
            "courseid": "$courseid",
            "coursename": "$coursename",
            "userinfo": "$user_details.user_details",
            "modulename": "$moduledetails.modulename",
            "topicname": "$moduledetails.topicdetails.topicname",
            "activityname": "$moduledetails.topicdetails.activityname",
            "activityid": "$moduledetails.topicdetails.activityid",
            "startdate": "$moduledetails.topicdetails.startdate",
            "enddate": "$moduledetails.topicdetails.enddate",
            "status": "$Status",
            "attendencedetails": "$moduledetails.topicdetails.attendencedetails",
            "Learners": "$moduledetails.topicdetails.attendencedetails.Learners",
            "UserId": "$moduledetails.topicdetails.attendencedetails.UserId",
            "attendencefile": "$moduledetails.topicdetails.attendencefile"
          }
        }]
    };
    let responsedata = await invoke.makeHttpCall("post", "aggregateData", postdata);
    let responseLiveclassroomdata = responsedata.data;
    let liveclassroomJson = {};
    let upcoming = 0;
    let ongoing = 0;
    let completed = 0;
    let learners = []
    let learnerDetails = []
    responseLiveclassroomdata.forEach(element => {
      switch (element.status) {
        case 'Up Coming':
          upcoming++
          break;
        case 'On going':
          ongoing++
          break;
        case 'Completed':
          completed++
          break;
        default:
      }

      element.userinfo.forEach(ele => {
        learners.push({ "UserId": ele.id, "UserName": ele.name, "EmailId": ele.email })
      })
      if (element.Learners !== undefined) {
        // learners.push(element.Learners)
        element.attendencedetails.forEach(item => {
          learnerDetails.push({
            "learner": item.Learners,
            "UserId": item.UserId,
            "Attendence": item.Attendence
          })
        })
      }
    })
    let merged = [].concat.apply([], learners);
    let uniqueLearners = merged.filter(function (item, pos) {
      return merged.indexOf(item) == pos;
    });
    let responseLiveclassroom = uniqueLearners.map(item => {
      let obj = {}
      obj.UserId = item.UserId
      obj.UserName = item.UserName
      obj.EmailId = item.EmailId
      let attended = 0;
      let missed = 0;
      var status = "Inactive";
      learnerDetails.forEach(element => {
        if (element.UserId === item.UserId) {
          obj.UserId = element.UserId;
          if (element.Attendence === 'Yes' || element.Attendence === 'yes') {
            attended++
          }else if(element.Attendence === 'No' || element.Attendence === 'no') {
            missed++
          }                
          if (attended === 0) {
            status = "Inactive"
          }         
          else {
            status = "Active"
          }
          obj.Attended = attended
          obj.Missed = missed
          obj.Status = status
        }
      })
      return obj
    })
    let mergeinfo = {}
    responseLiveclassroom.forEach(element => {
      if (mergeinfo.hasOwnProperty(element.UserId)) {
        if (element.Attended) {
          mergeinfo[element.UserId]["Attended"] = element.Attended
        }
        if (element.Missed) {
          mergeinfo[element.UserId]["Missed"] = element.Missed
        }
        if (element.Status) {
          mergeinfo[element.UserId]["Status"] = element.Status
        }
      } else {
        mergeinfo[element.UserId] = {
          "UserId": element.UserId,
          "LearnerName": element.UserName,
          "EmailId": element.EmailId,
          "Attended": element.Attended ? element.Attended : 0,
          "Missed": element.Missed ? element.Missed : 0,
          "Status": element.Status ? element.Status : 'Inactive'
        }
      }
    })
    var FinalOutput = Object.keys(mergeinfo).map(function (key) {
      return mergeinfo[key];
    });
    var liveclassroominfo = [{
      "SessionCount": responseLiveclassroomdata.length,
      "CompletedCount": completed,
      "UpcomingCount": upcoming,
      "Checked": "False",
      "LearnersDetails": FinalOutput
    }];
    if (responseLiveclassroomdata && responseLiveclassroomdata.length) {
      return {
        success: true,
        data: liveclassroominfo
      }
    } else {
      return {
        success: false,
        message: "There is no more record."
      }
    }
  } catch (err) {
    return err;
  }
};
let getliveClassroomdetailReport = async (data, date) => {
  try {
    var userid = data.userid;
    var querydata = [{
      "batchid": data.batchid
    }, {
      "courseid": data.courseid
    }];
    var postdata = {
      database: 'course',
      model: 'activity_details',
      docType: 1,
      query: [{
        $match: {
          $and: querydata
        }
      }, {
        $unwind: "$moduledetails"
      }, {
        $unwind: "$moduledetails.topicdetails"
      }, {
        $match: {
          "moduledetails.topicdetails.activitytype": "Live Classroom"
        }
      }, {
        $addFields: {
          "Status": {
            "$cond": {
              "if": {
                "$gt": ["$moduledetails.topicdetails.startdate",
                  date
                ]
              },
              "then": "Up Coming",
              "else": {
                "$cond": {
                  "if": {
                    "$lt": ["$moduledetails.topicdetails.enddate",
                      date
                    ]
                  },
                  "then": "Completed",
                  "else": "On going"
                }
              }
            }
          }
        }
      }, {
        $project: {
          "batchid": "$batchid",
          "courseid": "$courseid",
          "coursename": "$coursename",
          "modulename": "$moduledetails.modulename",
          "topicname": "$moduledetails.topicdetails.topicname",
          "activityname": "$moduledetails.topicdetails.activityname",
          "activityid": "$moduledetails.topicdetails.activityid",
          "startdate": "$moduledetails.topicdetails.startdate",
          "enddate": "$moduledetails.topicdetails.enddate",
          "status": "$Status",
          "attendencedetails": "$moduledetails.topicdetails.attendencedetails",
          "Learners": "$moduledetails.topicdetails.attendencedetails.Learners",
          "UserId": "$moduledetails.topicdetails.attendencedetails.UserId",
          "attendencefile": "$moduledetails.topicdetails.attendencefile"
        }
      }]
    };
    let responsedata = await invoke.makeHttpCall("post", "aggregateData", postdata);
    let responseLiveclassroomdata = responsedata.data;
    let learners = []
    let learnerDetails = []
    let moduleArray = []
    responseLiveclassroomdata.forEach(element => {
      learners.push(userid)
      moduleArray.push({
        "modulename": element.modulename,
        "topicname": element.topicname,
        "startdate": element.startdate,
        "enddate": element.enddate,
        "activityname": element.activityname,
      })
      if (element.Learners !== undefined) {
        element.attendencedetails.forEach(item => {
          learnerDetails.push({
            "learner": item.Learners,
            "UserId": item.UserId,
            "modulename": element.modulename,
            "topicname": element.topicname,
            "startdate": element.startdate,
            "enddate": element.enddate,
            "activityname": element.activityname,
            "Attendence": item.Attendence
          })
        })
      }
      else {
        learnerDetails.push({
          "UserId": userid,
          "modulename": element.modulename,
          "topicname": element.topicname,
          "startdate": element.startdate,
          "enddate": element.enddate,
          "activityname": element.activityname,
          "Attendence": "-"
        })
      }
    })

    let merged = [].concat.apply([], learners);
    let uniqueLearners = merged.filter(function (item, pos) {
      return merged.indexOf(item) == pos;
    });
    let responseLiveclassroom = uniqueLearners.map(item => {
      let obj = {}
      obj.UserId = item
      obj.LearnerInfo = []
      var status = "Active"
      var durationspent = ""
      if (learnerDetails.length > 0) {
        learnerDetails.forEach(element => {
          var start_date = moment(element.startdate, 'YYYY-MM-DD HH:mm:ss');
          var end_date = moment(element.enddate, 'YYYY-MM-DD HH:mm:ss');
          let diff = end_date.diff(start_date);
          let courseduration = moment.utc(diff).format("HH:mm:ss");
          let userIDnew = element.UserId;
          if (userIDnew.trim() === item.trim()) {
            if (element.Attendence === "Yes" || element.Attendence === "yes") {
              durationspent = courseduration
              status = "Active"
            }
            else if (element.Attendence === "No" || element.Attendence === "no") {
              status = "Inactive"
              durationspent = "00:00:00"
            }
            else {
              status = "noAttend"
              durationspent = "-"
            }
            obj.LearnerInfo.push({
              "ModuleName": element.modulename,
              "TopicName": element.topicname,
              "Description": element.activityname,
              "DateTime": element.startdate,
              "CourseDuration": courseduration,
              "DurationSpent": durationspent,
              "Status": status
            })
          }
        })
      }
      else {
        moduleArray.forEach(j => {
          obj.LearnerInfo.push({
            "ModuleName": j.modulename,
            "TopicName": j.topicname,
            "Description": j.activityname,
            "DateTime": j.startdate,
            "CourseDuration": "-",
            "DurationSpent": "-",
            "Status": "Inactive"
          })
        })
      }
      return obj
    })
    if (responseLiveclassroomdata && responseLiveclassroomdata.length) {
      return {
        success: true,
        data: responseLiveclassroom
      }
    } else {
      return {
        success: false,
        message: "There is no more record."
      }
    }
  } catch (err) {
    return err;
  }
};

let getliveClassroomdetailReport_new = async (data, date) => {
  try {
    var postdata = {
      database: 'course',
      model: 'activity_details',
      docType: 1,
      query: [
        {"$match":{"$and":[{"batchid": data.batchid},{"courseid": data.courseid}]}},
        {"$lookup":{"from":"batch_details","localField":"batchid","foreignField":"batchid","as":"user_details"}},
        {"$unwind":"$user_details"},
        {"$unwind":"$moduledetails"},
        {"$unwind":"$moduledetails.topicdetails"},
        {"$match":{"moduledetails.topicdetails.activitytype":"Live Classroom"}},
        {"$addFields":{"Status":{"$cond":{"if":{"$gt":["$moduledetails.topicdetails.startdate","2021-11-20T06:32:38.448Z"]},"then":"Up Coming","else":{"$cond":{"if":{"$lt":["$moduledetails.topicdetails.enddate","2021-11-20T06:32:38.448Z"]},"then":"Completed","else":"On going"}}}}}},
        {"$project":{
            "batchid":"$batchid",
            "courseid":"$courseid",
            "coursename":"$coursename",
            "userinfo":"$user_details.user_details",
            "modulename":"$moduledetails.modulename",
            "topicname":"$moduledetails.topicdetails.topicname",
            "activityname":"$moduledetails.topicdetails.activityname",
            "activityid":"$moduledetails.topicdetails.activityid",
            "startdate":"$moduledetails.topicdetails.startdate",
            "enddate":"$moduledetails.topicdetails.enddate",
            "status":"$Status",            
            "attendencedetails":"$moduledetails.topicdetails.attendencedetails"
        }},
        { $sort:{ startdate: -1}}
    ]
    };
    let responsedata = await invoke.makeHttpCall("post", "aggregateData", postdata);
    let responseLiveclassroomdata = responsedata.data;   
    if (responseLiveclassroomdata && responseLiveclassroomdata.length) {
      const liveClassRoomArr = []      
      let upcoming = 0;
      let ongoing = 0;
      let completed = 0;
      
      responseLiveclassroomdata.forEach((item,i)=>{
        switch (item.status) {
          case 'Up Coming':
            upcoming++
            break;
          case 'On going':
            ongoing++
            break;
          case 'Completed':
            completed++
            break;
          default:
        }
          var start_date = moment(item.startdate, 'YYYY-MM-DD HH:mm:ss');
          var end_date = moment(item.enddate, 'YYYY-MM-DD HH:mm:ss');
          let diff = end_date.diff(start_date);
          let courseduration = moment.utc(diff).format("HH:mm:ss");
        if(typeof item.attendencedetails !== 'undefined'){
          item.attendencedetails.forEach((attElem, attIndex)=>{
            var durationSpent = (attElem.Attendence == 'Yes') ? courseduration : '00:00:00'
            var leanerStatus = (attElem.Attendence == 'Yes') ? 'Attended' : 'Missed'
            liveClassRoomArr.push({
              LearnerName: attElem.Learners,
              ModuleName: item.modulename,
              TopicName: item.topicname,
              Description: item.activityname,
              DateTime: item.startdate,
              CourseDuration: courseduration,
              DurationSpent: durationSpent,
              Status: leanerStatus
            })
          })          
        }else{
          item.userinfo.forEach((userElem, userIndex)=>{           
            liveClassRoomArr.push({
              LearnerName: userElem.name,
              ModuleName: item.modulename,
              TopicName: item.topicname,
              Description: item.activityname,
              DateTime: item.startdate,
              CourseDuration: courseduration,
              DurationSpent: '00:00:00',
              Status: '-'
            })           
          })
        }
      })
      return {
        success: true,
        data: [{
          SessionCount: responseLiveclassroomdata.length,
          CompletedCount: completed,
          UpcomingCount: upcoming,
          Checked: false,          
          LearnersDetails: liveClassRoomArr
        }]
      }
    } else {
      return {
        success: false,
        message: "There is no more record."
      }
    }
  } catch (err) {
    err = (err.message) ? err.message : err
    return { success: false, message: err }
  }
};



let getassignmentDetails = async (params, data) => {
  try {

    let readData = {
      database: 'user',
      model: 'user_uploaded_doc',
      docType: 1,
      query: [
        {
          $match: {
            $and: [{
              "files.batchid": params.batchid,
              "files.course_id": params.courseid
            }]
          }
        },
        {
          $unwind: {
            path: "$files",
            preserveNullAndEmptyArrays: true
          }
        },
        {
          $match: {
            $and: [{
              "files.batchid": params.batchid,
              "files.course_id": params.courseid
            }]

          }
        },
        {
          $lookup: {
            from: "users_v2",
            localField: "user_id",
            foreignField: "user_id",
            as: "full_name"
          }
        },
        {
          $unwind: "$full_name"
        },
        {
          $project:
          {
            "userid": "$user_id",
            "fullname": "$full_name.full_name",
            "files": "$files",
          }
        }]
    }
    let filesResponse = await invoke.makeHttpCall("post", "aggregateData", readData);
    let responsetest = filesResponse.data;

    let batchLearners = data.batch.message
    let batchArray = []
    let activity = []
    batchLearners.forEach(i => {
      batchArray.push({
        "UserId": i.Userdetails.id,
        "UserName": i.Userdetails.name,
        "EmailId": i.Userdetails.email
      })
    })

    if (responsetest) {
      let fileunique = [...new Set(responsetest.map(item => item.files.activityId))];
      let filesinfo = [];
      responsetest.map(fitem => {
        filesinfo.push({
          "userid": fitem.userid,
          "username": fitem.fullname.full_name,
          "status": fitem.files.submit_status,
          "grade_status": fitem.files.grade_status
        })
      })
      let responseAssignment = batchArray.map(fileitem => {
        let assignmentcount = 0;
        let filesAssignmentCount = 0;
        let graded = 0;
        let fileobj = {}
        fileobj.UserId = fileitem.UserId
        fileobj.EmailId = fileitem.EmailId
        filesinfo.forEach(element => {
          if (element.userid === fileitem.UserId) {
            filesAssignmentCount++
            fileobj.UserId = fileitem.UserId
            fileobj.UserName = fileitem.UserName
            if (element.status === 'late' || element.status === 'ontime' || element.status === 'submitted' || element.status === 'graded' || element.grade_status === 'Evaluated') {
              assignmentcount++
            }
            if (element.grade_status === 'Evaluated' || element.status === 'graded') {
              graded++
            }
            fileobj.AssignmentCount = assignmentcount;
            fileobj.AssignmentGradedCount = graded;
            fileobj.filesAssignmentCount = filesAssignmentCount;
          }
          else {
            fileobj.UserId = fileitem.UserId
            fileobj.UserName = fileitem.UserName
            fileobj.AssignmentCount = assignmentcount;
            fileobj.AssignmentGradedCount = graded;
            fileobj.filesAssignmentCount = filesAssignmentCount;
          }
        })
        return fileobj;
      })
      var assignmentreport = [{
        "AssignmentOverallCount": fileunique.length,
        "Assignmentuser": responseAssignment
      }]
      return {
        success: true,
        message: assignmentreport,
      };
    }
    else {
      return {
        success: false,
        message: "There is no more record."
      }
    }
  } catch (error) {
    if (error && error.code == 'ECONNREFUSED') {
      return {
        success: false,
        message: 'Dataservice not running'
      }
    } else {
      return {
        success: false,
        message: error
      }
    }
  }
}
let getperformDetails = async (params, data) => {
  try {
    let readData = {
      database: 'user',
      model: 'user_uploaded_doc',
      docType: 1,
      query: [
        {
          $match: {
            $and: [{
              "performActivity.batchid": params.batchid,
              "performActivity.course_id": params.courseid
            }]
          }
        },
        {
          $unwind: {
            path: "$performActivity",
            preserveNullAndEmptyArrays: false
          }
        },
        {
          $match: {
            $and: [{
              "performActivity.batchid": params.batchid,
              "performActivity.course_id": params.courseid
            }]
          }
        },
        {
          $lookup: {
            from: "users_v2",
            localField: "user_id",
            foreignField: "user_id",
            as: "full_name"
          }
        },
        {
          $unwind: "$full_name"
        },
        {
          $project:
          {
            "userid": "$user_id",
            "fullname": "$full_name.full_name",
            "perform": "$performActivity"
          }
        }]
    }
    let matchResponse = await invoke.makeHttpCall("post", "aggregateData", readData);
    let responsedata = matchResponse.data
    let batchLearners = data.batch.message
    let batchArray = []
    batchLearners.forEach(i => {
      batchArray.push({
        "UserId": i.Userdetails.id,
        "UserName": i.Userdetails.name,
        "EmailId": i.Userdetails.email
      })
    })
    let responsePerform = [];
    let performinfo = [];
    let activity = [];
    responsedata.map(performitem => {
      activity.push(performitem.perform.activityId)
      performinfo.push({
        "userid": performitem.userid,
        "username": performitem.fullname.full_name,
        "status": performitem.perform.submit_status,
        "grade_status": performitem.perform.grade_status
      })
    })
    let performunique = [...new Set(activity.map(item => item))];
    responsePerform = batchArray.map(pitem => {
      var performcount = 0;
      var PerformAssignmentCount = 0;
      var graded = 0
      let pobj = {}
      pobj.UserId = pitem.UserId
      pobj.UserName = pitem.UserName
      pobj.EmailId = pitem.EmailId
      performinfo.forEach(element => {
        if (element.userid === pitem.UserId) {
          PerformAssignmentCount++
          pobj.UserId = pitem.UserId
          pobj.UserName = pitem.UserName
          if (element.status === 'submitted' || element.status === 'graded' || element.grade_status === 'Evaluated') {
            performcount++
          }
          if (element.grade_status === 'Evaluated' || element.status === 'graded') {
            graded++
          }
          pobj.PerformCount = performcount
          pobj.PerformGradedCount = graded
          pobj.PerformAssignmentCount = PerformAssignmentCount
        }
        else {
          pobj.UserId = pitem.UserId
          pobj.UserName = pitem.UserName
          pobj.PerformCount = performcount
          pobj.PerformGradedCount = graded
          pobj.PerformAssignmentCount = PerformAssignmentCount
        }
      })
      return pobj;
    })
    var performreport = [{
      "PerformOverall": performunique.length,
      "performuser": responsePerform
    }]
    return {
      success: true,
      message: performreport
    };
  } catch (error) {
    if (error && error.code == 'ECONNREFUSED') {
      return {
        success: false,
        message: 'Dataservice not running'
      }
    } else {
      return {
        success: false,
        message: error
      }
    }
  }
}
let getprojectDetails = async (params, data) => {
  try {
    let readData = {
      database: 'user',
      model: 'user_uploaded_doc',
      docType: 1,
      query: [
        {
          $match: {
            $and: [{
              "projectActivity.batchid": params.batchid,
              "projectActivity.course_id": params.courseid
            }]
          }
        },
        {
          $unwind: {
            path: "$projectActivity",
            preserveNullAndEmptyArrays: true
          }
        },
        {
          $match: {
            $and: [{
              "projectActivity.batchid": params.batchid,
              "projectActivity.course_id": params.courseid
            }]
          }
        },
        {
          $lookup: {
            from: "users_v2",
            localField: "user_id",
            foreignField: "user_id",
            as: "full_name"
          }
        },
        {
          $unwind: "$full_name"
        },
        {
          $project:
          {
            "userid": "$user_id",
            "fullname": "$full_name.full_name",
            "project": "$projectActivity"
          }
        }]
    }
    let matchResponse = await invoke.makeHttpCall("post", "aggregateData", readData);
    let responsedata = matchResponse.data
    let batchArray = []
    let batchLearners = data.batch.message
    batchLearners.forEach(i => {
      batchArray.push({
        "UserId": i.Userdetails.id,
        "UserName": i.Userdetails.name,
        "EmailId": i.Userdetails.email
      })
    })
    let responseProject = [];
    let projectinfo = [];
    let activity = [];
    responsedata.map(proitem => {
      activity.push(proitem.project.activityId)
      projectinfo.push({
        "userid": proitem.userid,
        "status": proitem.project.submit_status,
        "grade_status": proitem.project.grade_status
      })
    })
    let projectunique = [...new Set(activity.map(item => item))];
    responseProject = batchArray.map(projectitem => {
      let projectcount = 0;
      let ProjectAssignmentCount = 0;
      let graded = 0
      let projectobj = {}
      projectobj.UserId = projectitem.UserId
      projectobj.UserName = projectitem.UserName
      projectobj.EmailId = projectitem.EmailId
      projectinfo.forEach(async (element) => {
        if (element.userid === projectitem.UserId) {
          ProjectAssignmentCount++
          projectobj.UserId = projectitem.UserId
          projectobj.UserName = projectitem.UserName
          if (element.status === 'late' || element.status === 'ontime' || element.status === 'submitted' || element.status === 'graded' || element.grade_status === 'Evaluated') {
            projectcount++
          }
          if (element.grade_status === 'Evaluated' || element.status === 'graded') {
            graded++
          }
          projectobj.ProjectCount = projectcount
          projectobj.ProjectGradedCount = graded
          projectobj.ProjectAssignmentCount = ProjectAssignmentCount
        }
        else {
          projectobj.UserId = projectitem.UserId
          projectobj.UserName = projectitem.UserName
          projectobj.ProjectCount = projectcount
          projectobj.ProjectGradedCount = graded
          projectobj.ProjectAssignmentCount = ProjectAssignmentCount
        }
      })
      return projectobj
    })
    var projectreport = [{
      "ProjectOverall": projectunique.length,
      "projectuser": responseProject
    }]
    return {
      success: true,
      message: projectreport
    }
  } catch (error) {
    if (error && error.code == 'ECONNREFUSED') {
      return {
        success: false,
        message: 'Dataservice not running'
      }
    } else {
      return {
        success: false,
        message: error
      }
    }
  }
}
let getDiscussforumLearner = async (params, data) => {
  try {
    let matchData = {
      database: 'user',
      model: 'comment_status',
      docType: 1,
      query: [
        {
          $match: {
            $and: [{ "batch_details.batch_id": params.batchid, "course_details.course_id": params.courseid }]

          }
        },
        {
          $unwind: {
            path: "$batch_details",
            preserveNullAndEmptyArrays: false
          }
        },
        {
          $unwind: {
            path: "$course_details",
            preserveNullAndEmptyArrays: false
          }
        },
        {
          $match: {
            $and: [{ "batch_details.batch_id": params.batchid, "course_details.course_id": params.courseid }]

          }
        },
        {
          $unwind: {
            path: "$thread_details",
            preserveNullAndEmptyArrays: true
          }
        },
        {
          $unwind: {
            path: "$comment_details",
            preserveNullAndEmptyArrays: true
          }
        },
        {
          $unwind: {
            path: "$comment_details.nodebb_response",
            preserveNullAndEmptyArrays: true
          }
        },
        {
          $lookup: {
            from: "users_v2",
            localField: "created_by",
            foreignField: "user_id",
            as: "full_name"
          }
        },
        {
          $unwind: "$full_name"
        },
        {
          $project:
          {
            "UserId": "$created_by",
            "fullname": "$full_name.full_name",
            "thread_details": "$thread_details.thread_id",
            "Comments": "$comment_details.nodebb_response",
            "thread_status": "$is_active"

          }
        }
      ]
    }
    let matchResponse = await invoke.makeHttpCall("post", "aggregateData", matchData);
    let responsedata = matchResponse.data
    let batchArray = []
    let batchLearners = data.batch.message
    batchLearners.map(i => {
      batchArray.push({
        "UserId": i.Userdetails.id,
        "UserName": i.Userdetails.name,
        "EmailId": i.Userdetails.email
      })
    })
    let uniqueLearners = [...new Set(batchArray.map(item => item))];
    let output = _.groupBy(responsedata, function (element) {
      if (element.UserId !== undefined) {
        return element.UserId
      }
    });
    var result = _.map(output, (value, user) => {
      return {
        UserId: user,
        ThreadCount: _.uniqBy(responsedata, 'thread_details').filter(item => item.thread_details !== 0 && item.thread_status === true && item.UserId === user).length,
      }
    });
    let commentsoutput = _.groupBy(responsedata, function (element) {
      if (element.Comments !== undefined) {
        return element.Comments.user.username
      }
    });
  //   commentsArray = []
    var commentresponse = _.map(commentsoutput, (value, user) => {
      return {
        UserId: user,
        CommentsCount: responsedata.filter(item => item.Comments !== undefined && item.Comments.toPid === 0 && item.Comments.deleted !== 1 && item.thread_status === true && item.Comments.user.username === user).length,
        RepliesCount: responsedata.filter(item => item.Comments !== undefined && item.Comments.toPid !== undefined && item.Comments.toPid !== 0 && item.Comments.deleted !== 1 && item.thread_status === true && item.Comments.user.username === user).length
      }
    });
    let updated = [].concat(result, commentresponse);
    var full = updated.filter(function (val) { return val !== undefined; });
    let filesinfo = [];
    let mergedict = {}
    full.forEach(element => {
      if (mergedict.hasOwnProperty(element.UserId)) {

        if (element.ThreadCount) {
          mergedict[element.UserId]["ThreadCount"] = element.ThreadCount
        }
        if (element.CommentsCount) {
          mergedict[element.UserId]["CommentsCount"] = element.CommentsCount
        }
        if (element.RepliesCount) {
          mergedict[element.UserId]["RepliesCount"] = element.RepliesCount
        }
      } else {
        mergedict[element.UserId] = {
          "UserId": element.UserId,
          "ThreadCount": element.ThreadCount ? element.ThreadCount : 0,
          "CommentsCount": element.CommentsCount ? element.CommentsCount : 0,
          "RepliesCount": element.RepliesCount ? element.RepliesCount : 0,
        }
      }
    })
    var FinalOutput1 = Object.keys(mergedict).map(function (key) {
      return mergedict[key];
    });
    let finaloutput = uniqueLearners.map(i => {
      let obj = {}
      obj.UserId = i.UserId
      obj.UserName = i.UserName
      obj.EmailId = i.EmailId
      obj.ThreadCount = 0
      obj.CommentsCount = 0
      obj.RepliesCount = 0
      obj.Status = "Inactive"
      obj.Checked = "False"
      FinalOutput1.forEach(j => {
        if (j.UserId === i.UserId) {
          obj.UserId = i.UserId
          obj.UserName = i.UserName
          obj.ThreadCount = j.ThreadCount
          obj.CommentsCount = j.CommentsCount
          obj.RepliesCount = j.RepliesCount
          if (j.ThreadCount === 0 && j.CommentsCount === 0 && j.RepliesCount === 0) {
            obj.Status = "Inactive"
          }
          else {
            obj.Status = "Active"
          }
          obj.Checked = "False"
        }
      })
      return obj
    })
    let CommentsOverll = _.sumBy(finaloutput, function (comm) {
      return comm.CommentsCount;
    });
    let RepliesOverall = _.sumBy(finaloutput, function (rep) {
      return rep.RepliesCount;
    });
    let ThreadOverll = _.sumBy(finaloutput, function (rep) {
      return rep.ThreadCount;
    });
    var discussdata = [{
      "ThreadOverll": ThreadOverll,
      "CommentsOverall": CommentsOverll,
      "RepliesOverall": RepliesOverall,
      "LearnerData": finaloutput
    }]
    if (matchResponse) {
      return { success: true, message: discussdata };
    } else {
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
let getDiscussforumLearnerDetail = async (params) => {
  try {
    let matchData = {
      database: 'user',
      model: 'comment_status',
      docType: 1,
      query: [
        {
          $match: {
            $and: [{ "batch_details.batch_id": params.batchid, "course_details.course_id": params.courseid }]

          }
        },
        {
          $unwind: {
            path: "$batch_details",
            preserveNullAndEmptyArrays: false
          }
        },
        {
          $unwind: {
            path: "$course_details",
            preserveNullAndEmptyArrays: false
          }
        },
        {
          $match: {
            $and: [{ "batch_details.batch_id": params.batchid, "course_details.course_id": params.courseid }]

          }
        },
        {
          $unwind: {
            path: "$thread_details",
            preserveNullAndEmptyArrays: false
          }
        },
        {
          $unwind: {
            path: "$module_details",
            preserveNullAndEmptyArrays: true
          }
        },
        {
          $unwind: {
            path: "$comment_details",
            preserveNullAndEmptyArrays: true
          }
        },
        {
          $unwind: {
            path: "$comment_details.nodebb_response",
            preserveNullAndEmptyArrays: true
          }
        },
        {
          $lookup: {
            from: "users_v2",
            localField: "created_by",
            foreignField: "user_id",
            as: "full_name"
          }
        },
        {
          $unwind: "$full_name"
        },
        {
          $project:
          {
            "UserId": "$created_by",
            "fullname": "$full_name.full_name",
            "Comments": "$comment_details.nodebb_response",
            "thread_details": "$thread_details.thread_id",
            "module_details": "$module_details.module_name",
            "thread_status": "$is_active"
          }
        }
      ]
    }
    let matchResponse = await invoke.makeHttpCall("post", "aggregateData", matchData);
    let responsedata = matchResponse.data
    let uniqueLearners = [params.userid]
    let threadArray = []
    var output = _.groupBy(responsedata, function (element) {
      return element.module_details
    });
    var result2 = _.map(output, (modules, key) => {
      return {
        UserId: modules[0].UserId,
        modulename: key,
        threadcount: _.uniqBy(modules, 'thread_details').filter(item => item.thread_details !== 0 && item.thread_status === true && item.UserId === params.userid).length
      }
    });
    let fileobj = []
    result2.map(item => {
      if (item.UserId === params.userid) {
        fileobj.push({
          "ModuleDetails": item.modulename,
          "ThreadCount": item.threadcount
        })
      }
      else {
        fileobj.push({
          "ModuleDetails": item.modulename,
          "ThreadCount": item.threadcount
        })
      }
    })
    let commentArray = []
    let RepliesArray = []
    responsedata.forEach(element1 => {
      let comment = 0
      let replies = 0
      let thread = 0
      if (element1.Comments !== undefined && element1.thread_status === true && element1.Comments.toPid === 0 && element1.Comments.deleted !== 1 && element1.Comments.user.username === params.userid) {
        comment++
        commentArray.push({
          "ModuleDetails": element1.module_details,
          "CommentsCount": comment++
        })
      }
      if (element1.Comments !== undefined && element1.thread_status === true && element1.Comments.toPid !== 0 && element1.Comments.toPid !== undefined && element1.Comments.deleted !== 1 && element1.Comments.user.username === params.userid) {
        replies++
        RepliesArray.push({
          "ModuleDetails": element1.module_details,
          "RepliesCount": replies
        })
      }
    })
    var helper = {};
    var resultnew = commentArray.reduce(function (r, o) {
      var key = o.ModuleDetails;

      if (!helper[key]) {
        helper[key] = Object.assign({}, o);
        r.push(helper[key]);
      } else {
        helper[key].CommentsCount += o.CommentsCount
      }
      return r;
    }, []);
    var helperreplies = {};
    var resultreplies = RepliesArray.reduce(function (r, o) {
      var key = o.ModuleDetails;
      if (!helperreplies[key]) {
        helperreplies[key] = Object.assign({}, o);
        r.push(helperreplies[key]);
      } else {
        helperreplies[key].RepliesCount += o.RepliesCount
      }
      return r;
    }, []);
    let updated = [].concat(fileobj, resultnew, resultreplies);
    var full = updated.filter(function (val) { return val !== undefined; });
    let filesinfo = [];
    let mergedict = {}
    full.forEach(element => {
      if (mergedict.hasOwnProperty(element.ModuleDetails)) {

        if (element.ThreadCount) {
          mergedict[element.ModuleDetails]["ThreadCount"] = element.ThreadCount
        }
        if (element.CommentsCount) {
          mergedict[element.ModuleDetails]["CommentsCount"] = element.CommentsCount
        }
        if (element.RepliesCount) {
          mergedict[element.ModuleDetails]["RepliesCount"] = element.RepliesCount
        }
      } else {
        mergedict[element.ModuleDetails] = {
          "ModuleName": element.ModuleDetails,
          "ThreadCount": element.ThreadCount ? element.ThreadCount : 0,
          "CommentsCount": element.CommentsCount ? element.CommentsCount : 0,
          "RepliesCount": element.RepliesCount ? element.RepliesCount : 0,
        }
      }
    })
    var FinalOutput1 = Object.keys(mergedict).map(function (key) {
      return mergedict[key];
    });
    if (matchResponse && matchResponse.data && matchResponse.data.length) {
      return { success: true, message: FinalOutput1 };
    } else {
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
let getBatchProgressionDiscuss = async (params, data) => {
  try {
    let matchData = {
      database: 'user',
      model: 'comment_status',
      docType: 1,
      query: [
        {
          $match: {
            "batch_details.batch_id": params.batchid
          }
        },
        {
          $unwind: {
            path: "$batch_details",
            preserveNullAndEmptyArrays: false
          }
        },
        {
          $match: {
            "batch_details.batch_id": params.batchid
          }
        },
        {
          $unwind: {
            path: "$course_details",
            preserveNullAndEmptyArrays: false
          }
        },
        {
          $unwind: {
            path: "$thread_details",
            preserveNullAndEmptyArrays: true
          }
        },
        {
          $unwind: {
            path: "$comment_details",
            preserveNullAndEmptyArrays: true
          }
        },
        {
          $unwind: {
            path: "$comment_details.nodebb_response",
            preserveNullAndEmptyArrays: true
          }
        },
        {
          $lookup: {
            from: "users_v2",
            localField: "created_by",
            foreignField: "user_id",
            as: "full_name"
          }
        },
        {
          $unwind: "$full_name"
        },
        {
          $project:
          {
            "UserId": "$created_by",
            "fullname": "$full_name.full_name",
            "BatchId": "$batch_details.batch_id",
            "CourseId": "$course_details.course_id",
            "CourseName": "$course_details.course_name",
            "Comments": "$comment_details.nodebb_response",
            "thread_details": "$thread_details.thread_id",
            "thread_status": "$is_active"
          }
        }
      ]
    }
    let matchResponse = await invoke.makeHttpCall("post", "aggregateData", matchData);
    let responsedata = matchResponse.data
    let batchLearners = data.batch.message
    let batchArray = []
    batchLearners.forEach(i => {
      batchArray.push({
        "UserId": i.Userdetails.id,
        "UserName": i.Userdetails.name,
        "CourseName": i.CourseDetails.name,
        "CourseId": i.CourseDetails.id,
        "CourseDesc": i.CourseDetails.description
      })
    })
    let output = _.groupBy(responsedata, function (element) {
      if (element.UserId !== undefined) {
        return element.UserId + "~" + element.CourseName
      }
    });
    var result = _.map(output, (value, user) => {
      return {
        UserId: user.split("~")[0],
        CourseName: user.split("~")[1],
        ThreadCount: _.uniqBy(responsedata, 'thread_details').filter(item => item.thread_details !== 0 && item.thread_status === true && item.UserId === user.split("~")[0]).length,
      }
    });
    let commentsoutput = _.groupBy(responsedata, function (element) {
      if (element.Comments !== undefined) {
        return element.Comments.user.username + "~" + element.CourseName
      }
    });
    var commentresponse = _.map(commentsoutput, (value, user) => {
      return {
        UserId: user.split("~")[0],
        CourseName: user.split("~")[1],
        CommentsCount: responsedata.filter(item => item.Comments !== undefined && item.Comments.toPid === 0 && item.Comments.deleted !== 1 && item.thread_status === true && item.Comments.user.username === user.split("~")[0]).length,
        RepliesCount: responsedata.filter(item => item.Comments !== undefined && item.Comments.toPid !== 0 && item.Comments.toPid !== undefined && item.Comments.deleted !== 1 && item.thread_status === true && item.Comments.user.username === user.split("~")[0]).length
      }
    });
    let updated = [].concat(result, commentresponse);
    var full = updated.filter(function (val) { return val !== undefined; });
    let filesinfo = [];
    let mergedict = {}
    full.forEach(element => {
      if (mergedict.hasOwnProperty(element.UserId)) {
        if (element.ThreadCount) {
          mergedict[element.UserId]["ThreadCount"] = element.ThreadCount
        }
        if (element.CommentsCount) {
          mergedict[element.UserId]["CommentsCount"] = element.CommentsCount
        }
        if (element.RepliesCount) {
          mergedict[element.UserId]["RepliesCount"] = element.RepliesCount
        }
      } else {
        mergedict[element.UserId] = {
          "UserId": element.UserId,
          "CourseName": element.CourseName,
          "ThreadCount": element.ThreadCount ? element.ThreadCount : 0,
          "CommentsCount": element.CommentsCount ? element.CommentsCount : 0,
          "RepliesCount": element.RepliesCount ? element.RepliesCount : 0,
        }
      }
    })
    var FinalOutput1 = Object.keys(mergedict).map(function (key) {
      return mergedict[key];
    });
    let finaloutput = batchArray.map(i => {
      let obj = {}
      obj.UserId = i.UserId
      obj.UserName = i.UserName
      obj.CourseName = i.CourseName
      obj.courseid = i.CourseId
      obj.description = i.CourseDesc
      obj.ThreadCount = 0
      obj.CommentsCount = 0
      obj.RepliesCount = 0
      obj.Status = "Inactive"
      obj.Checked = "False"
      FinalOutput1.forEach(j => {
        if (j.UserId === i.UserId && j.CourseName === i.CourseName) {
          obj.UserId = i.UserId
          obj.UserName = i.UserName
          obj.CourseName = j.CourseName
          obj.ThreadCount = j.ThreadCount
          obj.CommentsCount = j.CommentsCount
          obj.RepliesCount = j.RepliesCount
          if (j.ThreadCount === 0 && j.CommentsCount === 0 && j.RepliesCount === 0) {
            obj.Status = "Inactive"
          }
          else {
            obj.Status = "Active"
          }
          obj.Checked = "False"
        }
      })
      return obj
    })
    if (matchResponse) {
      return { success: true, message: finaloutput };
    } else {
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
let getBatchLiveClassroom = async (params, data) => {
  try {
    const date = new Date();
    let postdata = {
      database: 'course',
      model: 'activity_details',
      docType: 1,
      query: [
        {
          $match: {
            "batchid": params.batchid
          }
        },
        {
          $unwind: "$moduledetails"
        }, {
          $unwind: "$moduledetails.topicdetails"
        },
        {
          $match: {
            "moduledetails.topicdetails.activitytype": "Live Classroom"
          }
        },
        {
          $project: {
            "batchid": "$batchid",
            "courseid": "$courseid",
            "coursename": "$coursename",
            "attendencedetails": "$moduledetails.topicdetails.attendencedetails",
            "Learners": "$moduledetails.topicdetails.attendencedetails.Learners"
          }
        }]
    };
    let matchResponse = await invoke.makeHttpCall("post", "aggregateData", postdata);
    let responseLiveclassroomdata = matchResponse.data
    let batchLearners = data.batch.message
    let batchArray = []
    batchLearners.forEach(i => {
      batchArray.push({
        "UserId": i.Userdetails.id,
        "UserName": i.Userdetails.name,
        "CourseName": i.CourseDetails.name,
        "CourseId": i.CourseDetails.id,
        "CourseDesc": i.CourseDetails.description
      })
    })
    let learnerDetails = []
    responseLiveclassroomdata.forEach(element => {
      if (element.Learners !== undefined) {
        element.attendencedetails.forEach(item => {
          learnerDetails.push({
            "learner": item.Learners,
            "UserId": item.UserId,
            "CourseName": element.coursename,
            "Attendence": item.Attendence
          })
        })
      }
    })
    let responseLiveclassroom = batchArray.map(item => {
      let i = 0
      let obj = {}
      let attended = 0;
      let missed = 0;
      var status = "Inactive";
      obj.UserId = item.UserId
      obj.UserName = item.UserName
      obj.CourseName = item.CourseName
      obj.courseid = item.CourseId
      obj.description = item.CourseDesc
      obj.TotalLiveClassroom = 0
      obj.Attended = 0
      obj.Missed = 0
      obj.Status = "Inactive"
      learnerDetails.forEach(element => {
        if (element.UserId === item.UserId && element.CourseName === item.CourseName) {
          i++
          obj.UserId = element.UserId;
          if (element.Attendence === 'Yes') {
            attended++
            status = "Active"
          } else {
            missed++
            status = "Inactive"
          }
          if (attended < 0) {
            status = "Inactive"
          }
          obj.CourseName = element.CourseName
          obj.Attended = attended
          obj.Missed = missed
          obj.Status = status
          obj.TotalLiveClassroom = i
        }
      })
      return obj
    })
    if (responseLiveclassroom) {
      return { success: true, message: responseLiveclassroom };
    } else {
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
let getDiscussassignmentDetails = async (params, data) => {
  try {

    let readData = {
      database: 'user',
      model: 'user_uploaded_doc',
      docType: 1,
      query: [
        {
          $match: {

            "files.batchid": params.batchid
          }
        },
        {
          $unwind: {
            path: "$files",
            preserveNullAndEmptyArrays: true
          }
        },
        {
          $match: {

            "files.batchid": params.batchid
          }
        },
        {
          $lookup: {
            from: "users_v2",
            localField: "user_id",
            foreignField: "user_id",
            as: "full_name"
          }
        },
        {
          $unwind: "$full_name"
        },
        {
          $project:
          {
            "userid": "$user_id",
            "fullname": "$full_name.full_name",
            "files": "$files",
          }
        }]
    }
    let filesResponse = await invoke.makeHttpCall("post", "aggregateData", readData);
    let responsetest = filesResponse.data;
    let batchLearners = data.batch.message
    let batchArray = []
    let activity = []
    batchLearners.forEach(i => {
      batchArray.push({
        "UserId": i.Userdetails.id,
        "UserName": i.Userdetails.name,
        "CourseName": i.CourseDetails.name,
        "CourseId": i.CourseDetails.id,
        "CourseDesc": i.CourseDetails.description
      })
    })
    if (responsetest) {
      // let fileunique = [...new Set(responsetest.map(item => item.files.course_id))];
      let assignmentcount = 0;
      let filesinfo = [];
      let activity = []
      responsetest.map(fitem => {
        activity.push({
          "CourseId": fitem.files.course_id,
          "FileId": fitem.files.activityId
        })
        filesinfo.push({
          "userid": fitem.userid,
          "username": fitem.fullname.full_name,
          "status": fitem.files.submit_status,
          "CourseId": fitem.files.course_id
        })
      })
      let responseAssignment = batchArray.map(fileitem => {
        let assignmentcount = 0;
        let fileobj = {}
        var FilesAssignmentCount = 0;
        fileobj.UserId = fileitem.UserId
        fileobj.UserName = fileitem.UserName
        fileobj.CourseName = fileitem.CourseName
        fileobj.courseid = fileitem.CourseId
        fileobj.description = fileitem.CourseDesc
        filesinfo.forEach(element => {

          if (element.userid === fileitem.UserId && element.CourseId === fileitem.CourseId) {
            FilesAssignmentCount++
            fileobj.CourseName = fileitem.CourseName
            fileobj.UserId = fileitem.UserId
            fileobj.UserName = fileitem.UserName
            if (element.status === 'late' || element.status === 'ontime' || element.status === 'submitted' || element.status === 'graded') {
              assignmentcount++
            }

            fileobj.AssignmentCount = assignmentcount
            fileobj.FilesAssignmentCount = FilesAssignmentCount

          }
          else {
            fileobj.UserId = fileitem.UserId
            fileobj.UserName = fileitem.UserName
            fileobj.CourseName = fileitem.CourseName
            fileobj.AssignmentCount = assignmentcount
            fileobj.FilesAssignmentCount = FilesAssignmentCount
          }
        })
        return fileobj;
      })

      var assignmentreport = [{
        //"AssignmentOverallCount": fileunique.length,
        "Assignmentuser": responseAssignment
      }]
      return {
        success: true,
        message: assignmentreport,
      };
    }
    else {

      return {
        success: false,
        message: "There is no more record."
      }
    }
  } catch (error) {
    if (error && error.code == 'ECONNREFUSED') {
      return {
        success: false,
        message: 'Dataservice not running'
      }
    } else {
      return {
        success: false,
        message: error
      }
    }
  }
}
let getDiscussperformDetails = async (params, data) => {
  try {
    let readData = {
      database: 'user',
      model: 'user_uploaded_doc',
      docType: 1,
      query: [
        {
          $match: {
            "performActivity.batchid": params.batchid
          }
        },
        {
          $unwind: {
            path: "$performActivity",
            preserveNullAndEmptyArrays: false
          }
        },
        {
          $match: {
            "performActivity.batchid": params.batchid
          }
        },
        {
          $lookup: {
            from: "users_v2",
            localField: "user_id",
            foreignField: "user_id",
            as: "full_name"
          }
        },
        {
          $unwind: "$full_name"
        },
        {
          $project:
          {
            "userid": "$user_id",
            "fullname": "$full_name.full_name",
            "perform": "$performActivity"
          }
        }]
    }
    let matchResponse = await invoke.makeHttpCall("post", "aggregateData", readData);
    let responsedata = matchResponse.data
    let batchLearners = data.batch.message
    let batchArray = []
    batchLearners.forEach(i => {
      batchArray.push({
        "UserId": i.Userdetails.id,
        "UserName": i.Userdetails.name,
        "CourseName": i.CourseDetails.name,
        "CourseId": i.CourseDetails.id,
        "CourseDesc": i.CourseDetails.description
      })
    })
    let responsePerform = [];
    let performinfo = [];
    let activity = [];
    responsedata.map(performitem => {
      activity.push({
        "CourseId": performitem.perform.course_id,
        "performId": performitem.perform.activityId
      })
      performinfo.push({
        "userid": performitem.userid,
        "username": performitem.fullname.full_name,
        "status": performitem.perform.submit_status,
        "CourseId": performitem.perform.course_id
      })
    })
    responsePerform = batchArray.map(pitem => {
      //let performunique = _.uniqBy(activity,'CourseId').filter(item => item.performId !== 0 && item.CourseId === pitem.CourseId).length
      let performcount = 0;
      let pobj = {}
      var PerformAssignmentCount = 0;
      pobj.UserId = pitem.UserId
      pobj.UserName = pitem.UserName
      pobj.CourseName = pitem.CourseName
      pobj.courseid = pitem.CourseId
      pobj.description = pitem.CourseDesc
      performinfo.forEach(element => {
        if (element.userid === pitem.UserId && element.CourseId === pitem.CourseId) {
          PerformAssignmentCount++
          pobj.CourseName = pitem.CourseName
          pobj.UserId = pitem.UserId
          pobj.UserName = pitem.UserName
          if (element.status === 'submitted' || element.status === 'graded') {
            performcount++
          }
          pobj.PerformCount = performcount
          pobj.PerformAssignmentCount = PerformAssignmentCount
        }
        else {
          pobj.CourseName = pitem.CourseName
          pobj.UserId = pitem.UserId
          pobj.UserName = pitem.UserName
          pobj.PerformCount = performcount
          pobj.PerformAssignmentCount = PerformAssignmentCount
        }
      })

      return pobj;
    })
    var performreport = [{
      //"PerformOverall": performunique,
      "performuser": responsePerform
    }]
    return {
      success: true,
      message: performreport
    };
  } catch (error) {
    if (error && error.code == 'ECONNREFUSED') {
      return {
        success: false,
        message: 'Dataservice not running'
      }
    } else {
      return {
        success: false,
        message: error
      }
    }
  }
}
let getDiscussprojectDetails = async (params, data) => {
  try {
    let readData = {
      database: 'user',
      model: 'user_uploaded_doc',
      docType: 1,
      query: [
        {
          $match: {

            "projectActivity.batchid": params.batchid,
          }
        },
        {
          $unwind: {
            path: "$projectActivity",
            preserveNullAndEmptyArrays: true
          }
        },
        {
          $match: {

            "projectActivity.batchid": params.batchid,
          }
        },
        {
          $lookup: {
            from: "users_v2",
            localField: "user_id",
            foreignField: "user_id",
            as: "full_name"
          }
        },
        {
          $unwind: "$full_name"
        },
        {
          $project:
          {
            "userid": "$user_id",
            "fullname": "$full_name.full_name",
            "project": "$projectActivity",
          }
        }]
    }
    let matchResponse = await invoke.makeHttpCall("post", "aggregateData", readData);
    let responsedata = matchResponse.data
    let batchArray = []
    let batchLearners = data.batch.message
    batchLearners.forEach(i => {
      batchArray.push({
        "UserId": i.Userdetails.id,
        "UserName": i.Userdetails.name,
        "CourseName": i.CourseDetails.name,
        "CourseId": i.CourseDetails.id,
        "CourseDesc": i.CourseDetails.description
      })
    })
    let responseProject = [];
    let projectinfo = [];
    let activity = [];
    responsedata.map(proitem => {
      activity.push({ "CourseId": proitem.project.course_id, "ProjectId": proitem.project.activityId })
      projectinfo.push({
        "userid": proitem.userid,
        "username": proitem.fullname.full_name,
        "CourseId": proitem.project.course_id,
        "status": proitem.project.submit_status
      })
    })
    //let projectunique1 = _.uniqBy(responsedata,'project.course_id').filter(item => item.project.course_id !== 0).length
    responseProject = batchArray.map(projectitem => {
      let projectcount = 0;
      let projectobj = {}
      var ProjectAssginmentCount = 0;
      projectobj.UserId = projectitem.UserId
      projectobj.UserName = projectitem.UserName
      projectobj.CourseName = projectitem.CourseName
      projectobj.courseid = projectitem.CourseId
      projectobj.description = projectitem.CourseDesc
      projectinfo.forEach(async (element) => {
        if (element.userid === projectitem.UserId && element.CourseId === projectitem.CourseId) {
          ProjectAssginmentCount++
          projectobj.CourseName = projectitem.CourseName
          projectobj.UserId = projectitem.UserId
          projectobj.UserName = projectitem.UserName
          if (element.status === 'late' || element.status === 'ontime' || element.status === 'submitted' || element.status === 'graded') {
            projectcount++
          }
          projectobj.ProjectCount = projectcount
          projectobj.ProjectAssginmentCount = ProjectAssginmentCount
        }
        else {
          projectobj.CourseName = projectitem.CourseName
          projectobj.UserId = projectitem.UserId
          projectobj.UserName = projectitem.UserName
          projectobj.ProjectCount = projectcount
          projectobj.ProjectAssginmentCount = ProjectAssginmentCount
        }
      })

      return projectobj
    })

    var projectreport = [{
      //"ProjectOverall": projectunique,
      "projectuser": responseProject
    }]
    return {
      success: true,
      message: projectreport
    }
  } catch (error) {
    if (error && error.code == 'ECONNREFUSED') {
      return {
        success: false,
        message: 'Dataservice not running'
      }
    } else {
      return {
        success: false,
        message: error
      }
    }
  }
}
let getProgressionCourseDetails = async (params, data) => {
  try {
    let matchData = {
      database: 'user',
      model: 'player_module_dtl', 
      docType: 1,
      query:[
        { $match: {"batchid": params.batchid} },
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
                    estimated_time:"$topic.estimated_time",
                    knowledge_data:"$topic.knowledge_data",
                    progress_measure:"$topic.progress_measure"
                }}
            ],
            as: "topic_dtl"}}, 
        {$group:{
            _id:{    
            "user_name" : "$emailDetails.full_name",
            "user_id" : "$emailDetails.user_id",
            "Emailid" : "$emailDetails.emailObject.email",
            "course_name" : "$course_name",
            "feedback_status" : "$feedback_status",
            "course_percentage" : "$course_percentage",
            "status" : "$status",
            "location" : "$location",
            "course_id" : "$course_id",
            "updated_on" : "$updated_on",
            "startCourseTimeStamp" : "$startCourseTimeStamp",
            "endCourseTimeStamp" : "$endCourseTimeStamp",
            "lastTopic" : "$lastTopic",
            "version" : "$version",
            "topicIndex" : "$topicIndex",
            "moduleIndex" : "$moduleIndex",
            "resume_topic" : "$resume_topic"},
            module:{$addToSet:{
                        id : "$module.id",
                        modulestatus : "$module.modulestatus",
                        module_name : "$module.module_name",
                        week : "$module.week",
                        topic : "$topic_dtl"
                }}   
            }},
        {$project:{
            "_id":0,
            "Username":"$_id.user_name",
            "Userid":"$_id.user_id",
            "Emailid":"$_id.Emailid",
            "course_id":"$_id.course_id",
            "course_name":"$_id.course_name",
            "feedback_status" : "$_id.feedback_status",
            "course_percentage" : "$_id.course_percentage",
            "status" : "$_id.status",
            "location" : "$_id.location",
            "updated_on" : "$_id.updated_on",
            "startCourseTimeStamp" : "$_id.startCourseTimeStamp",
            "endCourseTimeStamp" : "$_id.endCourseTimeStamp",
            "lastTopic" : "$_id.lastTopic",
            "version" : "$_id.version",
            "topicIndex" : "$_id.topicIndex",
            "moduleIndex" : "$_id.moduleIndex",
            "resume_topic" : "$_id.resume_topic",
            "module":1
        }}
        ]
    }
    let matchResponse = await invoke.makeHttpCall("post", "aggregateData", matchData);
    let batchArray = []

    let batchLearners = data.batch.message
    batchLearners.forEach(i => {
      batchArray.push({
        "UserId": i.Userdetails.id,
        "UserName": i.Userdetails.name,
        "EmailId": i.Userdetails.email,
        "CourseName": i.CourseDetails.name,
        "CourseId": i.CourseDetails.id,
        "CourseDesc": i.CourseDetails.description,
        "MarkObtained": 'N/A',
        "MaxMark": 'N/A',
        "vocQuestion":0
      })
    })
    let overviewData = [];
    matchResponse.data.map(elementTemp => {
      let startDate = ''
      let endDate = ''
      let totalduration = []
      let markobtained = '';
      let maxmark = '';
      let vocQuestion = 0;
      elementTemp.module.forEach(ele => {
        ele.topic.forEach(item => {
          if(ele.topic.length == 1){
            if(typeof item.topic.knowledge_data != 'undefined' && typeof item.topic.knowledge_data.score_raw != 'undefined'){
              markobtained = item.topic.knowledge_data.score_raw
              maxmark = item.topic.knowledge_data.score_max
            }
          }
          if(item.topic.question !== undefined){
            vocQuestion = item.topic.question.length
          }
          var timecont = moment.duration(item.topic.session_time).asHours()
          totalduration.push(timecont)
        })
      })
      if (markobtained === '') {
        markobtained = 'N/A';
        maxmark = 'N/A';
      }
      if (elementTemp.startCourseTimeStamp !== undefined) {
        startDate = elementTemp.startCourseTimeStamp
      }
      else {
        startDate = "-"
      }
      if (elementTemp.endCourseTimeStamp !== undefined) {
        endDate = elementTemp.endCourseTimeStamp
      }
      else {
        endDate = "-"
      }
      var finalduration = totalduration.reduce((a, b) => a + b, 0)
      var decimalTimeString = finalduration;
      var decimalTime = parseFloat(decimalTimeString);
      decimalTime = decimalTime * 60 * 60;
      var hours = Math.floor((decimalTime / (60 * 60)));
      decimalTime = decimalTime - (hours * 60 * 60);
      var minutes = Math.floor((decimalTime / 60));
      decimalTime = decimalTime - (minutes * 60);
      var seconds = parseInt(decimalTime % 60, 10);
      if (hours < 10) {
        hours = "0" + hours;
      }
      if (minutes < 10) {
        minutes = "0" + minutes;
      }
      if (seconds < 10) {
        seconds = "0" + seconds;
      }
      var moduleduration = "" + hours + ":" + minutes + ":" + seconds;
      overviewData.push({
        userId: elementTemp.Userid, leanerName: elementTemp.Username, courseProgression: elementTemp.course_percentage ? elementTemp.course_percentage : 0, duration: moduleduration,
        startDate: startDate, endDate: endDate, checked: false, courseStatus: elementTemp.status, courseid: elementTemp.course_id, markobtained: markobtained,maxmark: maxmark,vocQuestion:vocQuestion
      })
    })
    let responseProject = batchArray.map(progressitem => {
      let progressobj = {}
      progressobj.UserId = progressitem.UserId
      progressobj.UserName = progressitem.UserName
      progressobj.CourseName = progressitem.CourseName
      progressobj.EmailId = progressitem.EmailId
      progressobj.courseid = progressitem.CourseId
      progressobj.description = progressitem.CourseDesc
      progressobj.MarkObtained = progressitem.MarkObtained
      progressobj.MaxMark = progressitem.MaxMark
      progressobj.vocQuestion = progressitem.vocQuestion
      overviewData.forEach(async (element) => {
        if (element.userId === progressitem.UserId && element.courseid === progressitem.CourseId) {
          progressobj.CourseName = progressitem.CourseName
          progressobj.UserId = progressitem.UserId
          progressobj.UserName = progressitem.UserName
          progressobj.SelfLearningCompletion = element.courseProgression
          progressobj.StartDate = element.startDate
          progressobj.EndDate = element.endDate
          progressobj.DurationSpent = element.duration
          progressobj.MarkObtained = element.markobtained
          progressobj.MaxMark = element.maxmark
          progressobj.vocQuestion = element.vocQuestion
        }
      })
      return progressobj;
    })

    if (matchResponse) {
      return { success: true, message: responseProject };
    } else {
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
const getUserDetailsForBatchProgReport = async (userIdArr)=>{
  try{
    let matchData = {
      database: 'user',
      model: 'users_v2',
      docType: 1,
      query: [
        { $match:{ user_id: { $in: userIdArr}}}    
        ,{ $project:{ _id:0, UserId: "$user_id", year: { $ifNull:["$year",""]}, 
        semester: { $ifNull:["$semester",""]}, 
        department: { $ifNull:["$department",""]},
        college_id: { $ifNull:["$college_id",""]},  
        business_unit: { $ifNull:["$profileObject.professional.businessUnit",""]},
        designation: { $ifNull:["$profileObject.professional.job_role",""]},
        employee_id: { $ifNull:["$employee_id",""]},
        Emailid: "$emailObject.email",
        mobileNumber: { $ifNull: ["$mobileObject.mobile_no", ""] },
        organisation: { $ifNull: ["$org_dtl.org_name", ""] },
        }
        }                
    ]
    }
    let matchResponse = await invoke.makeHttpCall("post", "aggregateData", matchData);
    if (matchResponse && matchResponse.data && matchResponse.data.length) {
      return { success: true, message: matchResponse.data };
    } else {
      return { success: false, message: "There is no more record." };
    }
  }catch (error){
    if (error && error.code == 'ECONNREFUSED') {
      return { success: false, message: 'Dataservice not running' }
    } else {
      return { success: false, message: error }
    }
  }  
}

const getq_nd_aForBatchProgReport = async (userIdArr,params)=>{
  try{
    let matchData = {
      database: 'course',
      model: 'engineersforum',
      docType: 1,
      query: [
        { $match:{ $and:[{ userId: { $in: userIdArr} }, { batchId: params.batchid},{courseId :params.CourseIdArr ?{$in:params.CourseIdArr}:{$exists:true}}]}}
        ,{ $group:{_id:{userId:"$userId", courseId:"$courseId"},questionArr:{ $push:{ "questionId":"$Question.questionId",isRelevant:"$isRelevant"}}}}
        ,{ $project:{_id:0,userId:"$_id.userId", courseId: "$_id.courseId",totalQuestions:{ $size:"$questionArr"},relevantQuestions:{$size:{ $filter:{ "input":"$questionArr", as:"el", cond: { $eq:["$$el.isRelevant","isRelevant"]}}}},irrelevantQuestions:{$size:{ $filter:{ "input":"$questionArr", as:"el", cond: { $eq:["$$el.isRelevant","notRelevant"]}}}}}                
        } 
    ]
    }
    let matchResponse = await invoke.makeHttpCall("post", "aggregateData", matchData);
    if (matchResponse && matchResponse.data && matchResponse.data.length) {
      return { success: true, message: matchResponse.data };
    } else {
      return { success: false, message: "There is no more record." };
    }
  }catch (error){
    if (error && error.code == 'ECONNREFUSED') {
      return { success: false, message: 'Dataservice not running' }
    } else {
      return { success: false, message: error }
    }
  }  
}

let getBatchCourseDetailsRevamp = async (params) => {
  try {   
    let matchQuery = [{ $match: { "batchid": params.batchid } },
    { $unwind: "$course_details" },
    { $match: { $and:[{"course_details.course_division": { $not:{ $eq:"stepenglish"}}}]}},
    { $unwind: "$user_details" },      
    { $project: { UserId:"$user_details.id",UserName: "$user_details.name", CourseName: "$course_details.name", CourseId: "$course_details.id", CourseDesc: "$course_details.description", EmailId: "$user_details.email", isActive:"$user_details.is_active",sem:"$course_details.semester"}}
  ]

  if(typeof params.semester !=='undefined'){
    matchQuery[2].$match.$and.push(params.semester ? {"course_details.semester": params.semester}: {})
  }  
  searchvalue = (params.searchvalue) ? JSON.parse(params.searchvalue) : ''
  if(searchvalue != ''){
    searchvalue.forEach(el=>{
        if(el.UserName){
            matchQuery.push({ $match: { UserName: { $regex: el.UserName, $options:'i'}}})
        }
        if(el.CourseName){
            matchQuery.push({ $match: { CourseName: { $regex: el.CourseName, $options:'i'}}})
        }
        if(el.EmailId){
          matchQuery.push({ $match: { EmailId: { $regex: el.EmailId, $options:'i'}}})
      }
    })
  }
  if(params.type == 'Active'){
    matchQuery.splice(4,0,{$match:{'user_details.is_active':true}})
  }

    let readData = {
      database: 'course',
      model: 'batch_details',
      docType: 1,
      query: matchQuery
    }
    let matchResponse = await invoke.makeHttpCall("post", "aggregateData", readData);
    if (matchResponse && matchResponse.data && matchResponse.data.length) {
      return { success: true, message: matchResponse.data };
    } else {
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

let getBatchProgressionDiscussRevamp = async (params, data) => {
  try {
    let matchData = {
      database: 'user',
      model: 'comment_status',
      docType: 1,
      query: [
        {"$match":{"batch_details.batch_id": params.batchid,'course_details.course_id':params.CourseIdArr ? {$in:params.CourseIdArr} :{$exists:true} }},
        {"$unwind":{"path":"$comment_details","preserveNullAndEmptyArrays":true}},
        {"$lookup":{"from":"users_v2","localField":"created_by","foreignField":"user_id","as":"full_name"}},{"$unwind":"$full_name"},
        {"$project":{"UserId":"$created_by","fullname":"$full_name.full_name","BatchId":"$batch_details.batch_id","CourseId":"$course_details.course_id","CourseName":"$course_details.course_name","Comments":"$comment_details.nodebb_response","thread_details":"$thread_details.thread_id","thread_status":"$is_active"}}
      ]
    }
    let matchResponse = await invoke.makeHttpCall("post", "aggregateData", matchData);
    let responsedata = matchResponse.data  
    var FinalOutput1 = []
    if(responsedata.length > 0){
      let output = _.groupBy(responsedata, function (element) {
        if (element.UserId !== undefined) {
          return element.UserId + "~" + element.CourseName
        }
      });
      var result = _.map(output, (value, user) => {
        return {
          UserId: user.split("~")[0],
          CourseName: user.split("~")[1],
          ThreadCount: _.uniqBy(responsedata, 'thread_details').filter(item => item.thread_details !== 0 && item.thread_status === true && item.UserId === user.split("~")[0]).length,
        }
      });
      let commentsoutput = _.groupBy(responsedata, function (element) {
        if (element.Comments !== undefined) {
          return element.Comments.user.username + "~" + element.CourseName
        }
      });
      var commentresponse = _.map(commentsoutput, (value, user) => {
        return {
          UserId: user.split("~")[0],
          CourseName: user.split("~")[1],
          CommentsCount: responsedata.filter(item => item.Comments !== undefined && item.Comments.toPid === 0 && item.Comments.deleted !== 1 && item.thread_status === true && item.Comments.user.username === user.split("~")[0]).length,
          RepliesCount: responsedata.filter(item => item.Comments !== undefined && item.Comments.toPid !== 0 && item.Comments.toPid !== undefined && item.Comments.deleted !== 1 && item.thread_status === true && item.Comments.user.username === user.split("~")[0]).length
        }
      });
      let updated = [].concat(result, commentresponse);
      var full = updated.filter(function (val) { return val !== undefined; });
      let filesinfo = [];
      let mergedict = {}
      full.forEach(element => {
        if (mergedict.hasOwnProperty(element.UserId)) {
          if (element.ThreadCount) {
            mergedict[element.UserId]["ThreadCount"] = element.ThreadCount
          }
          if (element.CommentsCount) {
            mergedict[element.UserId]["CommentsCount"] = element.CommentsCount
          }
          if (element.RepliesCount) {
            mergedict[element.UserId]["RepliesCount"] = element.RepliesCount
          }
        } else {
          mergedict[element.UserId] = {
            "UserId": element.UserId,
            "CourseName": element.CourseName,
            "ThreadCount": element.ThreadCount ? element.ThreadCount : 0,
            "CommentsCount": element.CommentsCount ? element.CommentsCount : 0,
            "RepliesCount": element.RepliesCount ? element.RepliesCount : 0,
          }
        }
      })
      FinalOutput1 = Object.keys(mergedict).map(function (key) {
        return mergedict[key];
      });
      return { success: true, message: FinalOutput1 };      
    }else{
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

let getBatchLiveClassroomRevamp = async (params, data) => {
  try {
    const date = new Date();
    let postdata = {
      database: 'course',
      model: 'activity_details',
      docType: 1,
      query: [
        {
          $match: {
            "batchid": params.batchid, courseid:params.CourseIdArr ? {$in:[params.CourseIdArr]} :{$exists:true}
          }
        },
        {
          $unwind: "$moduledetails"
        }, {
          $unwind: "$moduledetails.topicdetails"
        },
        {
          $match: {
            "moduledetails.topicdetails.activitytype": "Live Classroom"
          }
        },
        {
          $project: {
            "batchid": "$batchid",
            "courseid": "$courseid",
            "coursename": "$coursename",
            "attendencedetails": "$moduledetails.topicdetails.attendencedetails",
            "Learners": "$moduledetails.topicdetails.attendencedetails.Learners"
          }
        },
        { $facet:{ "totalLiveClassCount": [ { $group:{_id:"$courseid", count:{ $sum: 1}}} ],
          "liveClassRoomLearnerDet": [ { $match:{ batchid: params.batchid}} ] }}
      ]
    };
    let matchResponse = await invoke.makeHttpCall("post", "aggregateData", postdata);
    if(matchResponse.data && matchResponse.data[0].liveClassRoomLearnerDet.length){
      let responseLiveclassroomdata = matchResponse.data[0].liveClassRoomLearnerDet
    let learnerDetails = []
    responseLiveclassroomdata.forEach(element => {
      if (element.Learners !== undefined) {
        element.attendencedetails.forEach(item => {
          learnerDetails.push({
            "learner": item.Learners,
            "UserId": item.UserId,
            "CourseId": element.courseid,
            "CourseName": element.coursename,
            "Attendence": item.Attendence
          })
        })
      }
    })
    if (learnerDetails.length > 0) {
      return { success: true, data: { learnerDetails: learnerDetails, totalLiveClassCount: matchResponse.data[0].totalLiveClassCount } };
    } else {
      return { success: false, message: "There is no more record." };
    }
    }else{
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

let getDiscussassignmentDetailsRevamp = async (params, data) => {
  try {

    let readData = {
      database: 'user',
      model: 'user_uploaded_doc',
      docType: 1,
      query: [
        {
          $match: {

            "files.batchid": params.batchid
          }
        },
        {
          $unwind: {
            path: "$files",
            preserveNullAndEmptyArrays: true
          }
        },
        {
          $match: {
            "files.batchid": params.batchid,
            'files.course_id': params.CourseIdArr ?{$in:params.CourseIdArr}:{$exists:true}
          }
        },
        {
          $lookup: {
            from: "users_v2",
            localField: "user_id",
            foreignField: "user_id",
            as: "full_name"
          }
        },
        {
          $unwind: "$full_name"
        },
        {
          $project:
          {
            "userid": "$user_id",
            "fullname": "$full_name.full_name",
            "files": "$files",
          }
        }]
    }
    let filesResponse = await invoke.makeHttpCall("post", "aggregateData", readData);
    let responsetest = filesResponse.data;
    let filesinfo = []
    if (responsetest.length > 0){
      responsetest.map(fitem => {
        filesinfo.push({
          "userid": fitem.userid,
          "username": fitem.fullname.full_name,
          "status": fitem.files.submit_status,
          "CourseId": fitem.files.course_id
        })
      })
      return { success: true, message: filesinfo };      
    }else {
      return { success: false, message: "There is no more record." };
    }
  } catch (error) {
    if (error && error.code == 'ECONNREFUSED') {
      return {
        success: false,
        message: 'Dataservice not running'
      }
    } else {
      return {
        success: false,
        message: error
      }
    }
  }
}

let getDiscussperformDetailsRevamp = async (params, data) => {
  try {
    let readData = {
      database: 'user',
      model: 'user_uploaded_doc',
      docType: 1,
      query: [
        {
          $match: {
            "performActivity.batchid": params.batchid
          }
        },
        {
          $unwind: {
            path: "$performActivity",
            preserveNullAndEmptyArrays: false
          }
        },
        {
          $match: {
            "performActivity.batchid": params.batchid,
            'performActivity.course_id': params.CourseIdArr ?{$in:params.CourseIdArr}:{$exists:true}
          }
        },
        {
          $lookup: {
            from: "users_v2",
            localField: "user_id",
            foreignField: "user_id",
            as: "full_name"
          }
        },
        {
          $unwind: "$full_name"
        },
        {
          $project:
          {
            "userid": "$user_id",
            "fullname": "$full_name.full_name",
            "perform": "$performActivity"
          }
        }]
    }
    let matchResponse = await invoke.makeHttpCall("post", "aggregateData", readData);
    let responsedata = matchResponse.data
    let performinfo = [];
    responsedata.map(performitem => {
      performinfo.push({
        "userid": performitem.userid,
        "username": performitem.fullname.full_name,
        "status": performitem.perform.submit_status,
        "CourseId": performitem.perform.course_id
      })
    })    
    if(performinfo.length > 0){
      return { success: true, message: performinfo }
    }else{
      return { success: true, message: responsetest }
    }

  } catch (error) {
    if (error && error.code == 'ECONNREFUSED') {
      return {
        success: false,
        message: 'Dataservice not running'
      }
    } else {
      return {
        success: false,
        message: error
      }
    }
  }
}

let getDiscussprojectDetailsRevamp = async (params, data) => {
  try {
    let readData = {
      database: 'user',
      model: 'user_uploaded_doc',
      docType: 1,
      query: [
        {
          $match: {

            "projectActivity.batchid": params.batchid,
          }
        },
        {
          $unwind: {
            path: "$projectActivity",
            preserveNullAndEmptyArrays: true
          }
        },
        {
          $match: {

            "projectActivity.batchid": params.batchid,
            'projectActivity.course_id': params.CourseIdArr ?{$in:params.CourseIdArr}:{$exists:true}
          }
        },
        {
          $lookup: {
            from: "users_v2",
            localField: "user_id",
            foreignField: "user_id",
            as: "full_name"
          }
        },
        {
          $unwind: "$full_name"
        },
        {
          $project:
          {
            "userid": "$user_id",
            "fullname": "$full_name.full_name",
            "project": "$projectActivity",
          }
        }]
    }
    let matchResponse = await invoke.makeHttpCall("post", "aggregateData", readData);
    let responsedata = matchResponse.data
    let responseProject = [];
    let projectinfo = [];
    responsedata.map(proitem => {
      projectinfo.push({
        "userid": proitem.userid,
        "username": proitem.fullname.full_name,
        "CourseId": proitem.project.course_id,
        "status": proitem.project.submit_status
      })
    })
    if(projectinfo.length > 0){
      return { success: true, message: projectinfo };      
    }else{
      return { success: false, message: "No data" };      
    }

  } catch (error) {
    if (error && error.code == 'ECONNREFUSED') {
      return {
        success: false,
        message: 'Dataservice not running'
      }
    } else {
      return {
        success: false,
        message: error
      }
    }
  }
}

let getProgressionCourseDetailsRevamp = async (params, data) => {
  try {
    let matchData = {
      database: 'user',
      model: 'player_topic_dtl', 
      docType: 1,
      query:[
        { $match: {"batchid": params.batchid,"course_id": params.CourseIdArr ? {$in:params.CourseIdArr}:{$exists:true}} },
        {$addFields:{ 
          "completed_topic":{
              "$cond": { 
              "if": { "$eq": [ "$topic.status", 'Passed'] }, 
              "then": 1,
              "else":0}}
              }},
        { $group:{_id:{user_id: "$user_id", course_id: "$course_id"}, topic_session_time:{ $push: "$topic.session_time"},topic_questions: { $push: "$topic.question"}, knowledge_data: { $push: "$topic.knowledge_data"},
        total_topic:{$sum:1},
        completed_topic:{$sum:"$completed_topic"}}},
        { $project: { user_id: "$_id.user_id",total_topic:1, 
        completed_topic:1,course_id: "$_id.course_id", topic_session_time: 1, topic_questions: 1, knowledge_data:1, _id:0}}
        ]
    }
    let matchResponse = await invoke.makeHttpCall("post", "aggregateData", matchData);
    let overviewData = [];
    matchResponse.data.map(elementTemp => {
      // let startDate = ''
      // let endDate = ''
      let totalduration = []
      let markobtained = 'N/A';
      let maxmark = 'N/A';
      let vocQuestion = 0;
      elementTemp.topic_session_time.forEach(ele => {
        if(typeof ele != 'undefined'){
          var timecont = moment.duration(ele).asHours()
          totalduration.push(timecont)
        }        
      })
      if(elementTemp.topic_questions.length > 0){
        elementTemp.topic_questions.forEach(ele => {
          vocQuestion += ele.length
        })
      }
      if(elementTemp.knowledge_data.length > 0){
        elementTemp.knowledge_data.forEach(ele => {
          if(typeof ele.score_raw != 'undefined'){
            markobtained = ele.score_raw            
          }
          if(typeof ele.score_max != 'undefined'){
            maxmark = ele.score_max
          }
        })
      }
      var finalduration = totalduration.reduce((a, b) => a + b, 0)
      var decimalTimeString = finalduration;
      var decimalTime = parseFloat(decimalTimeString);
      decimalTime = decimalTime * 60 * 60;
      var hours = Math.floor((decimalTime / (60 * 60)));
      decimalTime = decimalTime - (hours * 60 * 60);
      var minutes = Math.floor((decimalTime / 60));
      decimalTime = decimalTime - (minutes * 60);
      var seconds = parseInt(decimalTime % 60, 10);
      if (hours < 10) {
        hours = "0" + hours;
      }
      if (minutes < 10) {
        minutes = "0" + minutes;
      }
      if (seconds < 10) {
        seconds = "0" + seconds;
      }
      var moduleduration = "" + hours + ":" + minutes + ":" + seconds;
      overviewData.push({
        userId: elementTemp.user_id,total_topic:elementTemp.total_topic, 
        completed_topic:elementTemp.completed_topic, duration: moduleduration, checked: false, courseid: elementTemp.course_id, markobtained: markobtained,maxmark: maxmark,vocQuestion:vocQuestion
      })

    })

    if (overviewData.length > 0) {
      return { success: true, message: overviewData };
    } else {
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

let getCourseModuleDetails = async (params, data) => {
  try {
    let readData = {
      database: 'user',
      model: 'player_module_dtl',
      docType: 1,
      query: [
        { $match: { "batchid": params.batchid ,course_id: params.CourseIdArr ?{$in:params.CourseIdArr}:{$exists:true} } },
        { $group:{_id:{ user_id: "$user_id", course_id: "$course_id"}, courseProgression:{ $first:"$course_percentage"}, startCourseTimeStamp: { $first: "$startCourseTimeStamp"}, endCourseTimeStamp: { $first: "$endCourseTimeStamp"}, status: { $first: "$status"}}},
        { $project: { user_id: "$_id.user_id", course_id: "$_id.course_id", courseProgression:1, startCourseTimeStamp:1, endCourseTimeStamp: 1, _id:0,
        status: {
          $cond: {
            if: { $eq: ["$status", "completed"] },
            then: "Completed",
            else: {
              "$cond": {
                "if": { "$eq": ["$status", "start"] },
                "then": "Yet to Start",
                "else": "Ongoing"
              }
            }
          }
        }
      }}  
        ]
    }
    let matchResponse = await invoke.makeHttpCall("post", "aggregateData", readData);
    if(matchResponse.data.length > 0){
      return { success: true, message: matchResponse.data };      
    }else{
      return { success: false, message: "No data" };      
    }

  } catch (error) {
    if (error && error.code == 'ECONNREFUSED') {
      return {
        success: false,
        message: 'Dataservice not running'
      }
    } else {
      return {
        success: false,
        message: error
      }
    }
  }
}

let getbatchinfo = async (params) => {
  try {   
    let readData = {
      database: 'course',
      model: 'batch_details',
      docType: 1,
      query: [{ $match: { "batchid": {$in:params.batchid } }},
      { $unwind: "$course_details" },
      { $match: { "course_details.course_division": {$nin:["stepenglish"]}}},
      { $unwind: "$user_details" },     
      {$count: "no_of_learners" }
    ]}
    let matchResponse = await invoke.makeHttpCall("post", "aggregateData", readData);
    if (matchResponse && matchResponse.data && matchResponse.data.length) {
      if(matchResponse.data[0].no_of_learners <= 1500){
        let readData1 = {
          database: 'course',
          model: 'batch_details',
          docType: 1,
          query: [{ $match: { "batchid": {$in:params.batchid } }},
          { $unwind: "$course_details" },
          { $match: { "course_details.course_division": {$nin:["stepenglish"]}}},
          { $unwind: "$user_details" },     
          { $project: { UserId:"$user_details.id",BatchId:"$batchid",BatchName:"$batchname",
          batchstartdate:"$batchstartdate",batchenddate:"$batchenddate",UserName: "$user_details.name", CourseName: "$course_details.name", CourseId: "$course_details.id", CourseDesc: "$course_details.description", EmailId: "$user_details.email"}}
        ]}
        let matchResponse1 = await invoke.makeHttpCall("post", "aggregateData", readData1);
        return { success: true, message: matchResponse1.data };
      }else{
        return { success: false, message: "Learners Data Too Large" };
      }      
    }else{
      return { success: false, message: "Batch Details Not Found" };
    }
  } catch (error) {
    if (error && error.code == 'ECONNREFUSED') {
      return { success: false, message: 'Dataservice is not running' }
    } else {
      return { success: false, message: error }
    }

  }
}
let getDF = async (params, data) => {
  try {
    let matchData = {
      database: 'user',
      model: 'comment_status',
      docType: 1,
      query: [
        {"$match":{"batch_details.batch_id": {$in:params.batchid}}},
        {"$unwind":{"path":"$comment_details","preserveNullAndEmptyArrays":true}},
        {"$project":{"UserId":"$created_by","BatchId":"$batch_details.batch_id","CourseId":"$course_details.course_id","CourseName":"$course_details.course_name","Comments":"$comment_details.nodebb_response","thread_details":"$thread_details.thread_id","thread_status":"$is_active"}}
      ]
    }
    let matchResponse = await invoke.makeHttpCall("post", "aggregateData", matchData);
    let responsedata = matchResponse.data  
    var FinalOutput1 = []
    if(responsedata.length > 0){
      let output = _.groupBy(responsedata, function (element) {
        if (element.UserId !== undefined) {
          return element.UserId + "~" + element.CourseName+ "~" +element.CourseId+ "~" +element.BatchId
        }
      });
      var result = _.map(output, (value, user) => {
        return {
          UserId: user.split("~")[0],
          CourseName: user.split("~")[1],
          CourseId: user.split("~")[2],
          BatchId: user.split("~")[3],
          ThreadCount: _.uniqBy(responsedata, 'thread_details').filter(item => item.thread_details !== 0 && item.thread_status === true && item.UserId === user.split("~")[0]).length,
        }
      });
      let commentsoutput = _.groupBy(responsedata, function (element) {
        if (element.Comments !== undefined) {
          return element.Comments.user.username + "~" + element.CourseName+ "~" +element.CourseId+ "~" +element.BatchId
        }
      });
      var commentresponse = _.map(commentsoutput, (value, user) => {
        return {
          UserId: user.split("~")[0],
          CourseName: user.split("~")[1],
          CourseId: user.split("~")[2],
          BatchId: user.split("~")[3],
          CommentsCount: responsedata.filter(item => item.Comments !== undefined && item.Comments.toPid === 0 && item.Comments.deleted !== 1 && item.thread_status === true && item.Comments.user.username === user.split("~")[0]).length,
          RepliesCount: responsedata.filter(item => item.Comments !== undefined && item.Comments.toPid !== 0 && item.Comments.toPid !== undefined && item.Comments.deleted !== 1 && item.thread_status === true && item.Comments.user.username === user.split("~")[0]).length
        }
      });
      let updated = [].concat(result, commentresponse);
      var full = updated.filter(function (val) { return val !== undefined; });
      let filesinfo = [];
      let mergedict = {}
      full.forEach(element => {
        if (mergedict.hasOwnProperty(element.UserId)) {
          if (element.ThreadCount) {
            mergedict[element.UserId]["ThreadCount"] = element.ThreadCount
          }
          if (element.CommentsCount) {
            mergedict[element.UserId]["CommentsCount"] = element.CommentsCount
          }
          if (element.RepliesCount) {
            mergedict[element.UserId]["RepliesCount"] = element.RepliesCount
          }
        } else {
          mergedict[element.UserId] = {
            "UserId": element.UserId,
            "BatchId": element.BatchId,
            "CourseId": element.CourseId,
            "CourseName": element.CourseName,
            "ThreadCount": element.ThreadCount ? element.ThreadCount : 0,
            "CommentsCount": element.CommentsCount ? element.CommentsCount : 0,
            "RepliesCount": element.RepliesCount ? element.RepliesCount : 0,
          }
        }
      })
      FinalOutput1 = Object.keys(mergedict).map(function (key) { return mergedict[key];});
      return { success: true, message: FinalOutput1 };      
    }else{
      return { success: false, message: "No Record Found!" };
    }
  } catch (error) {
    if (error && error.code == 'ECONNREFUSED') {
      return { success: false, message: 'Dataservice is not running' }
    } else {
      return { success: false, message: error }
    }
  }
}
let getmsteams = async (params, data) => {
  try {
    const date = new Date();
    let postdata = {
      database: 'course',
      model: 'activity_details',
      docType: 1,
      query: [{$match: {"batchid": {$in:params.batchid}}},
        {$unwind: "$moduledetails"}, 
        {$unwind: "$moduledetails.topicdetails"},
        {$match: {"moduledetails.topicdetails.activitytype": "Live Classroom"}},
        {$project: {
            "BatchId": "$batchid",
            "courseid": "$courseid",
            "coursename": "$coursename",
            "attendencedetails": "$moduledetails.topicdetails.attendencedetails",
            "Learners": "$moduledetails.topicdetails.attendencedetails.Learners"
         }},
        { $facet:{ "totalLiveClassCount": [ { $group:{_id:"$courseid", count:{ $sum: 1}}} ],
          "liveClassRoomLearnerDet": [{$match: {"BatchId": {$in:params.batchid}}}] }}
      ]
    };
    let matchResponse = await invoke.makeHttpCall("post", "aggregateData", postdata);
    if(matchResponse.data && matchResponse.data[0].liveClassRoomLearnerDet.length){
      let responseLiveclassroomdata = matchResponse.data[0].liveClassRoomLearnerDet
    let learnerDetails = []
    responseLiveclassroomdata.forEach(element => {
      if (element.Learners !== undefined) {
        element.attendencedetails.forEach(item => {
          learnerDetails.push({
            "learner": item.Learners,
            "BatchId": element.BatchId,
            "UserId": item.UserId,
            "CourseId": element.courseid,
            "CourseName": element.coursename,
            "Attendence": item.Attendence
          })
        })
      }
    })
    if (learnerDetails.length > 0) {
      return { success: true, data: { learnerDetails: learnerDetails, totalLiveClassCount: matchResponse.data[0].totalLiveClassCount } };
    } else {
      return { success: false, message: "No Record Found!" };
    }
    }else{
      return { success: false, message: "No Record Found!" };
    }    
  } catch (error) {
    if (error && error.code == 'ECONNREFUSED') {
      return { success: false, message: 'Dataservice is not running' }
    } else {
      return { success: false, message: error }
    }
  }
}

let getassignmentdtls = async (params, data) => {
  try {

    let readData = {
      database: 'user',
      model: 'user_uploaded_doc',
      docType: 1,
      query: [ {$match: {"files.batchid": {$in:params.batchid} } },
        { $unwind: { path: "$files", preserveNullAndEmptyArrays: true}},
        { $match: {"files.batchid": {$in:params.batchid}}},
        { $project:{
            "userid": "$user_id",
            "files": "$files",
          } }]
    }
    let filesResponse = await invoke.makeHttpCall("post", "aggregateData", readData);
    let responsetest = filesResponse.data;
    let filesinfo = []
    if (responsetest.length > 0){
      responsetest.map(fitem => {
        filesinfo.push({
          "userid": fitem.userid,
          "status": fitem.files.submit_status,
          "BatchId": fitem.files.batchid,
          "CourseId": fitem.files.course_id
        })
      })
      return { success: true, message: filesinfo };      
    }else {
      return { success: false, message: "No Record Found!" };
    }
  } catch (error) {
    if (error && error.code == 'ECONNREFUSED') {
      return {
        success: false,
        message: 'Dataservice is not running'
      }
    } else {
      return {
        success: false,
        message: error
      }
    }
  }
}

let getperformdtls = async (params, data) => {
  try {
    let readData = {
      database: 'user',
      model: 'user_uploaded_doc',
      docType: 1,
      query: [{$match: {"performActivity.batchid": {$in:params.batchid}}},
        { $unwind: {path: "$performActivity",preserveNullAndEmptyArrays: false}},
        { $match: {"performActivity.batchid": {$in:params.batchid}}},
        {$project:{
            "userid": "$user_id",
            "perform": "$performActivity"
          }}]
    }
    let matchResponse = await invoke.makeHttpCall("post", "aggregateData", readData);
    let responsedata = matchResponse.data
    let performinfo = [];
    responsedata.map(performitem => {
      performinfo.push({
        "userid": performitem.userid,
        "status": performitem.perform.submit_status,
        "BatchId": performitem.perform.batchid,
        "CourseId": performitem.perform.course_id
      })
    })    
    if(performinfo.length > 0){
      return { success: true, message: performinfo }
    }else{
      return { success: false, message: "No Record Found!" }
    }

  } catch (error) {
    if (error && error.code == 'ECONNREFUSED') {
      return {
        success: false,
        message: 'Dataservice is not running'
      }
    } else {
      return {
        success: false,
        message: error
      }
    }
  }
}

let getprojectdtls = async (params, data) => {
  try {
    let readData = {
      database: 'user',
      model: 'user_uploaded_doc',
      docType: 1,
      query: [ { $match: {"projectActivity.batchid": {$in:params.batchid}} },
        { $unwind: {path: "$projectActivity",preserveNullAndEmptyArrays: true}},
        {$match: {"projectActivity.batchid": {$in:params.batchid}}},       
        {$project:{
            "userid": "$user_id",
            "project": "$projectActivity",
          }}]
    }
    let matchResponse = await invoke.makeHttpCall("post", "aggregateData", readData);
    let responsedata = matchResponse.data
    let projectinfo = [];
    responsedata.map(proitem => {
      projectinfo.push({
        "userid": proitem.userid,
        "CourseId": proitem.project.course_id,
        "BatchId": proitem.project.batchid,
        "status": proitem.project.submit_status
      })
    })
    if(projectinfo.length > 0){
      return { success: true, message: projectinfo };      
    }else{
      return { success: false, message: "No Record Found!" };      
    }

  } catch (error) {
    if (error && error.code == 'ECONNREFUSED') {
      return {
        success: false,
        message: 'Dataservice is not running'
      }
    } else {
      return {
        success: false,
        message: error
      }
    }
  }
}
let gettopicsdtls = async (params, data) => {
  try {
    let matchData = {
      database: 'user',
      model: 'player_topic_dtl', 
      docType: 1,
      query:[
        { $match: {"batchid": {$in:params.batchid}} },
        {$addFields:{"completed_topic":{"$cond": {"if": { "$eq": [ "$topic.status", 'Passed'] }, "then": 1,"else":0}}}},
        { $group:{_id:{user_id: "$user_id", course_id: "$course_id", batchid: "$batchid"}, topic_session_time:{ $push: "$topic.session_time"},topic_questions: { $push: "$topic.question"}, knowledge_data: { $push: "$topic.knowledge_data"},
        total_topic:{$sum:1},completed_topic:{$sum:"$completed_topic"}}},
        {$lookup: {
                from: "player_module_dtl",
                let: { batchid: "$_id.batchid",user_id:"$_id.user_id",course_id:"$_id.course_id" },
                pipeline: [
                    { $match: { $and: [{ $expr: { $eq: ["$user_id", "$$user_id"] } },
                    { $expr: { $eq: ["$course_id", "$$course_id"] } }, 
                    { $expr: { "$eq": ["$batchid", "$$batchid"] } }] } },
                {$project:{
                    courseProgression:"$course_percentage", 
                    startCourseTimeStamp:1, 
                    endCourseTimeStamp: 1, 
                    _id:0,
                    status: {$cond: {
                    if: { $eq: ["$status", "completed"] },
                    then: "Completed",
                    else: { "$cond": {
                        "if": { "$eq": ["$status", "start"] },
                        "then": "Yet to Start",
                        "else": "Ongoing" }}}}
                        }}
                        ],as: "mod_dtl"
                    }},
                    { $project: { user_id: "$_id.user_id",total_topic:1,completed_topic:1,batchid: "$_id.batchid",course_id: "$_id.course_id", topic_session_time: 1, topic_questions: 1, knowledge_data:1, _id:0,
                        courseProgression:{ $arrayElemAt: [ "$mod_dtl.courseProgression", 0 ] },status:{ $arrayElemAt: [ "$mod_dtl.status", 0 ] },startCourseTimeStamp:{ $arrayElemAt: ["$mod_dtl.startCourseTimeStamp", 0 ] },
                        endCourseTimeStamp:{ $arrayElemAt: ["$mod_dtl.endCourseTimeStamp", 0 ] }}}
        ]}
    let matchResponse = await invoke.makeHttpCall("post", "aggregateData", matchData);
    let overviewData = [];
    matchResponse.data.map(elementTemp => {
      let totalduration = []
      let markobtained = 'N/A';
      let maxmark = 'N/A';
      let vocQuestion = 0;
      elementTemp.topic_session_time.forEach(ele => {
        if(typeof ele != 'undefined'){
          var timecont = moment.duration(ele).asHours()
          totalduration.push(timecont)
        }        
      })
      if(elementTemp.topic_questions.length > 0){
        elementTemp.topic_questions.forEach(ele => {
          vocQuestion += ele.length
        })
      }
      if(elementTemp.knowledge_data.length > 0){
        elementTemp.knowledge_data.forEach(ele => {
          if(typeof ele.score_raw != 'undefined'){
            markobtained = ele.score_raw            
          }
          if(typeof ele.score_max != 'undefined'){
            maxmark = ele.score_max
          }
        })
      }
      var finalduration = totalduration.reduce((a, b) => a + b, 0)
      var decimalTimeString = finalduration;
      var decimalTime = parseFloat(decimalTimeString);
      decimalTime = decimalTime * 60 * 60;
      var hours = Math.floor((decimalTime / (60 * 60)));
      decimalTime = decimalTime - (hours * 60 * 60);
      var minutes = Math.floor((decimalTime / 60));
      decimalTime = decimalTime - (minutes * 60);
      var seconds = parseInt(decimalTime % 60, 10);
      if (hours < 10) {
        hours = "0" + hours;
      }
      if (minutes < 10) {
        minutes = "0" + minutes;
      }
      if (seconds < 10) {
        seconds = "0" + seconds;
      }
      var moduleduration = "" + hours + ":" + minutes + ":" + seconds;
      overviewData.push({
        userId: elementTemp.user_id,total_topic:elementTemp.total_topic, 
        completed_topic:elementTemp.completed_topic, duration: moduleduration, checked: false, courseid: elementTemp.course_id, markobtained: markobtained,maxmark: maxmark,vocQuestion:vocQuestion,
        courseProgression:elementTemp.courseProgression,status:elementTemp.status,BatchId:elementTemp.batchid,
        startCourseTimeStamp:elementTemp.startCourseTimeStamp?elementTemp.startCourseTimeStamp:null,endCourseTimeStamp:elementTemp.endCourseTimeStamp?elementTemp.endCourseTimeStamp:null
      })
    })

    if (overviewData.length > 0) {
      return { success: true, message: overviewData };
    } else {
      return { success: false, message: "No Record Found!" };
    }
  } catch (error) {
    if (error && error.code == 'ECONNREFUSED') {
      return { success: false, message: 'Dataservice is not running' }
    } else {
      return { success: false, message: error }
    }
  }
}
const getqadtls = async (userIdArr,params)=>{
  try{
    let matchData = {
      database: 'course',
      model: 'engineersforum',
      docType: 1,
      query: [
        { $match:{ $and:[{ userId: { $in: userIdArr} }, { batchId: params.batchid}]}},
        { $group:{_id:{userId:"$userId", courseId:"$courseId"},questionArr:{ $push:{ "questionId":"$Question.questionId",isRelevant:"$isRelevant"}}}},
        { $project:{_id:0,userId:"$_id.userId", courseId: "$_id.courseId",totalQuestions:{ $size:"$questionArr"},relevantQuestions:{$size:{ $filter:{ "input":"$questionArr", as:"el", cond: { $eq:["$$el.isRelevant","isRelevant"]}}}},irrelevantQuestions:{$size:{ $filter:{ "input":"$questionArr", as:"el", cond: { $eq:["$$el.isRelevant","notRelevant"]}}}}}                
        } 
    ]
    }
    let matchResponse = await invoke.makeHttpCall("post", "aggregateData", matchData);
    if (matchResponse && matchResponse.data && matchResponse.data.length) {
      return { success: true, message: matchResponse.data };
    } else {
      return { success: false, message: "No Record Found!" };
    }
  }catch (error){
    if (error && error.code == 'ECONNREFUSED') {
      return { success: false, message: 'Dataservice is not running' }
    } else {
      return { success: false, message: error }
    }
  }  
}
module.exports = {
  getbatchInfo,
  getModuleAndTopicName,
  getCourseDetails,
  getdataCount,
  getactivityDetails,
  getliveClassroomReport,
  getliveClassroomdetailReport,
  getassignmentDetails,
  getprojectDetails,
  getperformDetails,
  getDiscussforumLearner,
  getDiscussforumLearnerDetail,
  getBatchProgressionDiscuss,
  getBatchLiveClassroom,
  getBatchDetails,
  getDiscussprojectDetails,
  getDiscussassignmentDetails,
  getDiscussperformDetails,
  getBatchCourseDetails,
  getProgressionCourseDetails,
  getUserDetailsForBatchProgReport,
  getq_nd_aForBatchProgReport,
  getliveClassroomdetailReport_new,
  getBatchCourseDetails,
  getBatchCourseDetailsRevamp,
  getBatchProgressionDiscussRevamp,
  getBatchLiveClassroomRevamp,
  getDiscussassignmentDetailsRevamp,
  getDiscussperformDetailsRevamp,
  getDiscussprojectDetailsRevamp,
  getProgressionCourseDetailsRevamp,
  getCourseModuleDetails,
  getbatchinfo,
  getDF,
  getmsteams,
  getassignmentdtls,
  getperformdtls,
  getprojectdtls,
  gettopicsdtls,
  getqadtls
}
