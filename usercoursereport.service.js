const invoke = require("../../lib/http/invoke");
let _=require('lodash');
var msg = require('../../messages/message.ts');
var mysql = require('mysql');
var connection = mysql.createPool({
    connectionLimit: 1000,
    connectTimeout  : 60 * 60 * 1000,
    acquireTimeout  : 60 * 60 * 1000,
    timeout         : 60 * 60 * 1000,
    host: process.env.MYSQL_HOST,
    user: process.env.MYSQL_USER,
    password: process.env.MYSQL_PASS,
    database: process.env.MYSQL_DBNAME
});
// const query = util.promisify(connection.query).bind(connection);

// var connection = mysql.createPool(process.env.MYSQL_DB);
const util = require('util');
const query = util.promisify(connection.query).bind(connection);

let getuserCourseReport = async (params) => {
    try {
        let userRecord;
        let batchRecord;
        let orgRecord;
        let enrollRecord;
        let orgkey;
        let courserows;
        if(params && params.userId!='undefined'){
            orgkey = {"admin_details.admin_email":params.userId, "type" : "organization"}
        } else{
            orgkey = {"is_active"  : true}
        }
        // get course Data -----------
        // courserows = await query("select course_name,course_id from courses where is_published = 1 and is_active = 1");
        
        var readcourses = {
            database: 'course',
            model: 'courses',
            docType: 1,
            query: [
                {$match:{$and:[{"is_published":true},{"is_active":true}]}},
                {$project:{"course_name":1,"course_id":1}}
                ]
        };
        courserows = await invoke.makeHttpCall("post", "aggregateData", readcourses);

        //get ORGANIZATION data
        let orgdata = {
            database: 'user',
            model: 'organization',
            docType: 1,
            query: [
                {$match : orgkey},
                {$unwind : "$group_details"},
                {"$addFields":{"groupId":"$group_details.group_id"}},
                {$project : {"organization_name": 1 , "groupId" : 1}},
                {$sort: {"_id" : -1}}
            ]
        }
        let orgData = await invoke.makeHttpCall("post", "aggregateData", orgdata);
        if (orgData && orgData.data && orgData.data.length > 0){ 
            orgRecord = orgData.data;
        }
        //get user data
        let postdata = {
            database:'user',
            model: 'users_v2',
            docType: 1,
            query: [ {$match:{is_active : true}},
                    {"$addFields":{"userName":"$full_name","organizationName": "LXP Organization", "groupId":"$group_mapping.group_id"}},
                    {$project : {"userName" : 1, "groupId": 1, "user_id" : 1 ,"organizationName" :1}},
                    {$sort: {"_id" : -1}}
                ]
            }
        let readUserData = await invoke.makeHttpCall("post", "aggregateData", postdata);
        if (readUserData && readUserData.data && readUserData.data.length > 0){ 
            userRecord = readUserData.data
            for (const userObj of userRecord){
                let lodashData4 = _.find(orgRecord, {groupId : userObj.groupId});
                if (lodashData4){
                    userObj.organizationName = lodashData4.organization_name
                }
            }
        }
          
        //get batch data
        var readdata = {
            database: 'course',
            model: 'batch_details',
            docType: 1,
            query: [
                    {$unwind : "$user_details"},
                    {$unwind : "$course_details"},
                    {"$addFields":{"course_id":"$course_details.id","user_id":"$user_details.id","organizationName":  "LXP Organization", "courseName":"","userName":"", "batchName":"$batchname"}},
                    {$project : {"course_id" : 1 , "user_id" : 1, "batchName": 1 , "batchid": 1, "organizationName": 1 , "courseName": 1, "userName":1}},
                    {$sort: {"_id" : -1}}
                ]
        };
        let batchData = await invoke.makeHttpCall("post", "aggregateData", readdata);
        if (batchData && batchData.data && batchData.data.length > 0){ 
            batchRecord = batchData.data;
            for (const batchObj of batchRecord){
                let lodashData3 = _.find(userRecord, {user_id : batchObj.user_id});
                if (lodashData3){
                    batchObj.userName = lodashData3.userName
                    batchObj.organizationName = lodashData3.organizationName
                }
                let lodashcourseData;
                if(courserows && courserows.data && courserows.data.length) lodashcourseData = _.find(courserows.data, {course_id : batchObj.course_id});
                if(lodashcourseData){
                    batchObj.courseName = lodashcourseData.course_name
                }
            }
        }
        // get enroll data ---> query: { user_id:"5f4363ba9c0ee70012ba9665"}
        var getdata = {
            database: 'course',
            model: 'user_course_mapping',
            docType: 1,
            query: [{$unwind : "$course_id"},
                    {"$addFields":{"batchName":"-" , "batchid" : "", "organizationName": "LXP Organization", "courseName":"","userName":"" }},
                    {$project : {"course_id" : 1 , "user_id" : 1, "batchName": 1 , "batchid": 1, "organizationName": 1 , "courseName": 1, "userName":1}},
                    {$sort: {"_id" : -1}}
            ]
        };
        let enrollData = await invoke.makeHttpCall("post", "aggregateData", getdata);
        if (enrollData && enrollData.data && enrollData.data.length > 0){ 
            enrollRecord = enrollData.data
            for (const enrollObj of enrollRecord){
                let lodashData = _.find(userRecord, {_id : enrollObj.user_id});
                if (lodashData){
                    enrollObj.userName = lodashData.userName
                    enrollObj.organizationName = lodashData.organizationName
                }
                let lodashcourseData;
                if(courserows && courserows.data && courserows.data.length) lodashcourseData = _.find(courserows.data, {course_id : enrollObj.course_id});
                if(lodashcourseData){
                    enrollObj.courseName = lodashcourseData.course_name
                }
            }
        }
        const allRecord = [...batchRecord, ...enrollRecord]
        return {success : true , data : allRecord , message : "All data"}
    }catch(error){
        return error
    }

};


let getOrganizationReport = async (params) => {
    try {
        let orgRecord;
        // ------ organization name -----
        let orgQuery = {
            database: 'user',
            model: 'organization',
            docType: 1,
            query: [{ $match: { type: "organization" } },
            { $project: { "organizationName": "$organization_name" , "name": "$admin_details.admin_username"} }
            ]
        }
        let orgData = await invoke.makeHttpCall("post", "aggregateData", orgQuery);
        if (orgData && orgData.data && orgData.data.length) {
            orgRecord = orgData.data;
            for (const iterator of orgRecord) {
                // ------ batch count -----
                let batchQuery = {
                    database: 'course',
                    model: 'batch_details',
                    docType: 1,
                    query: [
                    { $match: { "instructur_details.name": iterator.name } },
                    { $unwind: "$instructur_details" },
                    { $match: { "instructur_details.name": iterator.name } },
                    { $group: { "_id": "$batchid" } },
                    {
                        $group: {
                            "_id": "",
                            "batchCount":
                                { $sum: 1 }
                        }
                    }
                    ]
                }
                let batchData = await invoke.makeHttpCall("post", "aggregateData", batchQuery);
                
                // ------ course count -----
                let courseQuery = {
                    database: 'course',
                    model: 'batch_details',
                    docType: 1,
                    query: [
                    { $match: { "instructur_details.name": iterator.name } },
                    { $unwind: "$instructur_details" },
                    { $match: { "instructur_details.name": iterator.name } },
                    {$unwind:"$course_details"},
                    {$group:{"_id":"$course_details.id"}},
                    {$group : {"_id" : "",
                        "courseCount" :
                    {$sum:1}}}
                    ]
                }
                let courseData = await invoke.makeHttpCall("post", "aggregateData", courseQuery);

                                // ------ learner count -----
                                let learnerQuery = {
                                    database: 'course',
                                    model: 'batch_details',
                                    docType: 1,
                                    query: [
                                    { $match: { "instructur_details.name": iterator.name } },    
                                    { $unwind: "$instructur_details" },
                                    { $match: { "instructur_details.name": iterator.name } },
                                    {$unwind:"$user_details"},
                                    {$group:{"_id":"$user_details.id"}},
                                    {$group : {"_id" : "",
                                        "learnerCount" :
                                    {$sum:1}}}
                                    ]
                                }
                                let learnerData = await invoke.makeHttpCall("post", "aggregateData", learnerQuery);

                                
                iterator.batchCount = 0;
                iterator.courseCount = 0;
                iterator.learnerCount = 0;

                if (batchData && batchData.data && batchData.data.length) {
                    iterator.batchCount = batchData.data[0].batchCount
                }
                if (courseData && courseData.data && courseData.data.length) {
                    iterator.courseCount = courseData.data[0].courseCount
                }
                if (learnerData && learnerData.data && learnerData.data.length) {
                    iterator.learnerCount = learnerData.data[0].learnerCount
                }

            }
            return {success: true , data : orgRecord , message : 'Organization Report' }
        } else {
            return {success: false , message : 'No Data.' }
        }
    } catch (error) {
        return {success: false , message : error }
    }
}

module.exports = {
    getuserCourseReport,
    getOrganizationReport
}