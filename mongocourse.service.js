const invoke = require("../../lib/http/invoke");
var connection = require('../../config');
const util = require('util');
// Sonar qube fix --> query is declared but not used
// const query = util.promisify(connection.query).bind(connection);
var asyncLoop = require('node-async-loop');
var mySqlPro = require('../../lib/util/http');
var moment = require('moment');
var elsService = require('./els')
const fetch = require("node-fetch");

let _ = require('lodash');
const { map } = require("../../app");
const { forEach } = require("lodash");
let viewcourse = async (data) => {
    try {
        var coursedata = {
            database: 'course',
            model: 'courses',
            docType: 1,
            query: [
                {$match : {"course_id": data.course_id}},
                {$lookup: {
                    from: "ltitool",
                    localField: "ltiToolID",
                    foreignField: "_id",
                    as: "ltitoolObj"
                    }
                },
                { $unwind: { path: "$ltitoolObj", preserveNullAndEmptyArrays: true } }
            ]
        }
        let courseresponse = await invoke.makeHttpCall("post", "aggregateData", coursedata);
        if (courseresponse.data && courseresponse.data.length>0) {
         // Here,changed below courseresponse because of using aggregateData
         courseresponse.data = courseresponse.data[0]
            // review and rating ------------------
            var postdata = {
                database: 'course',
                model: 'review_and_rating',
                docType: 1,
                query: [
                    {
                        $match: {
                            course_id: data.course_id,
                            is_active: true
                        }
                    },
                    {
                        $lookup: {
                            from: "faq",
                            localField: "course_id",
                            foreignField: "course_id",
                            as: "faq"
                        }
                    }
                ]
            };
            let dataa = await invoke.makeHttpCall("post", "aggregateData", postdata);
            var rating_faq = dataa.data;
            courseresponse.data.review_and_faq = rating_faq

            // topic data  --------------------
            var postdata1 = {
                database: 'wca',
                model: 'module_details',
                docType: 1,
                query: [{ $match: { courseid: data.course_id } },
                {
                    $unwind: "$coursedetails",
                }, { $match: { "coursedetails.modulestatus": "true" } },
                {
                    $unwind: "$coursedetails.moduledetails",
                }, { $match: { "coursedetails.moduledetails.topicstatus": "true" } },
                {
                    "$group": {
                        "_id": "$coursedetails.modulename",
                        "moduleData": { "$push": "$coursedetails" },
                    }
                },
                {
                    $project: {
                        _id: 0, moduleData: "$moduleData"
                    }
                }
                ]
            };
            let timeData = await invoke.makeHttpCall("post", "aggregateData", postdata1);
            if (timeData && timeData.data && timeData.data.length) {
                var eboxdata = []
                var topicduration = []
                timeData.data.forEach(ele1 => {
                    ele1.moduleData.forEach(ele2 => {
                        if (ele2.moduledetails && ele2.moduledetails.ebox_attempt_id != "" && ele2.moduledetails.ebox_attempt_title != "") {
                            var obj = {
                                // "s.no":index+1,
                                "ebox_attempt_id": ele2.moduledetails.ebox_attempt_id,
                                "ebox_attempt_title": ele2.moduledetails.ebox_attempt_title,
                                "eboxtopic": ele2.moduledetails.topicname
                            }
                            eboxdata.push(obj)
                        }
                        if (ele2.moduledetails && ele2.moduledetails.topicname != "" && ele2.moduledetails.estimated_time != "" && ele2.modulename != "") {
                            var topictime = ele2.moduledetails.estimated_time
                            var obj1 = {
                                "modules": ele2.modulename,
                                "topics": ele2.moduledetails.topicname,
                                "duration": topictime    
                            }
                            topicduration.push(obj1)
                        }
                    });
                });
                courseresponse.data.topicduration = topicduration
                courseresponse.data.eboxData = eboxdata
                courseresponse.data.topicData = timeData.data;
            } else {
                courseresponse.data.topicduration = []
                courseresponse.data.eboxData = []
                courseresponse.data.topicData = [];
            }
            // timeData.data
            //-----------------------------------

            // ----------- get enrolled student count ---------
            let getLearnerCount = await getLearnerCountData(data);
            if (getLearnerCount && getLearnerCount.success && getLearnerCount.message.length) {
                courseresponse.data.totalLearners = getLearnerCount.message[0].count;
            }
            //---------------------------------------------------

            // ------------- get course enrolled status ---------
            let getEnrolledStatus;
            if (data.user_id != "admin") getEnrolledStatus = await getCourseEnrolledStatus(data);
            if (getEnrolledStatus && getEnrolledStatus.success && getEnrolledStatus.message.length) {
                // Sonar qube fix --> expected one semicolon but two were there
                courseresponse.data.course_enrollment_status = getEnrolledStatus.message[0].status_reason;
            }
            //--------------------------------------------------

            //Get Category Name
            var category_id = courseresponse.data.category_id
            if (category_id && category_id.length) {
              //  category_id = category_id[category_id.length - 1]

                var postdata2 = {
                    database: 'course',
                    model: 'course_category',
                    docType: 1,
                    query: [
                        { $match: { category_id: {$in:category_id }} },
                        {
                            $group: {
                                _id: "",
                                category_name: { $push:{
                                    id:"$category_id",
                                    name: "$category_name" }
                                }
                            }
                        }
                    ]
                };
                let category_details = await invoke.makeHttpCall("post", "aggregateData", postdata2);
                if (category_details && category_details.data && category_details.data.length) {
                    courseresponse.data.category_name = category_details.data[0].category_name
                }
                else{
                    courseresponse.data.category_name =[]
                }
            }
            else{
                courseresponse.data.category_name =[]
            }
            // ----------------- Get Category Name end 
            // Get course_sub_category Name
            var course_sub_category_id = courseresponse.data.parent_sub_category_id
            if (course_sub_category_id && course_sub_category_id.length) {
               // course_sub_category_id = course_sub_category_id[course_sub_category_id.length - 1]

                var postdata3 = {
                    database: 'course',
                    model: 'course_sub_category',
                    docType: 1,
                    query: [
                        { $match: { sub_category_id: {$in:course_sub_category_id }} },
                        {
                            $group: {
                                _id: "",
                                sub_category_name: { $push: {
                                    id:"$parent_category_id",
                                    name:"$sub_category_name" ,
                                    sub_category_id:"$sub_category_id"
                                }
                                }
                            }
                        }
                    ]
                };
                var sub_category_details = await invoke.makeHttpCall("post", "aggregateData", postdata3);
                if (sub_category_details && sub_category_details.data && sub_category_details.data.length) {
                    courseresponse.data.sub_category_name = sub_category_details.data[0].sub_category_name
                }
                else{
                    courseresponse.data.sub_category_name =[]
                }
            }
            else{
                courseresponse.data.sub_category_name = [] 
            }
            // ----------------- Get course_sub_category Name end

            // Get course_super_sub_category Name
            var super_sub_category_id = courseresponse.data.super_sub_category_id
            if (super_sub_category_id && super_sub_category_id.length) {
                // super_sub_category_id = super_sub_category_id[super_sub_category_id.length - 1]

                var postdata4 = {
                    database: 'course',
                    model: 'course_super_sub_category',
                    docType: 1,
                    query: [
                        { $match: { super_sub_category_id: {$in:super_sub_category_id} } },
                        {
                            $group: {
                                _id: "",
                                super_sub_category_name: { $push: {
                                    id:"$parent_category_id",
                                    name:"$super_sub_category_name",
                                    parent_sub_category_id:"$parent_sub_category_id"
                                 }
                                }
                            }
                        }
                    ]
                };
                var super_sub_category_details = await invoke.makeHttpCall("post", "aggregateData", postdata4);
                if (super_sub_category_details && super_sub_category_details.data && super_sub_category_details.data.length) {
                    courseresponse.data.super_sub_category_name = super_sub_category_details.data[0].super_sub_category_name
                }
                else{
                    courseresponse.data.super_sub_category_name =[]
                }
            }
            else{
                courseresponse.data.super_sub_category_name = [] 
            }
            var categoryArray = []
            courseresponse.data.category_name.forEach(ele1 => {
                var obj = {
                    "subCategoryId": "NA",
                    "subCategoryName": 'NA',
                    "superSubCategoryName": 'NA'
                }
                obj.categoryName = ele1.name;
                obj.categoryId = ele1.id;
                courseresponse.data.sub_category_name.forEach(ele2 => {
                    if (ele2.id.includes(ele1.id)) {
                        obj.subCategoryName = ele2.name;
                        obj.subCategoryId = ele2.sub_category_id;
                    }
                });
                var arr=[]
                if (obj.subCategoryId != 'NA') {
                    courseresponse.data.super_sub_category_name.forEach(ele3 => {
                        if (ele3.parent_sub_category_id.includes(obj.subCategoryId)) {
                            obj.superSubCategoryName = ele3.name;
                            arr.push(JSON.parse(JSON.stringify(obj)));
                        }
                    });
                }
                if(arr && arr.length>0){
                    arr.forEach(ele=>{
                        categoryArray.push(ele)
                    })
                }
                else{
                    categoryArray.push(obj)
              }  
            });
            courseresponse.data.categoryArray = categoryArray

            // ----------------- Get course_super_sub_category Name end
            // Get catalogue Name
            var catalogue_id = courseresponse.data.catalogue_id
            if (catalogue_id && catalogue_id.length) {
                // catalogue_id = catalogue_id[catalogue_id.length -1]

                var postdata5 = {
                    database: 'course',
                    model: 'catalogue',
                    docType: 1,
                    query: [
                        { $match: { catalogue_id: { $in: catalogue_id } } },
                        {
                            $group: {
                                _id: "",
                                catalogue_name: { $push: "$catalogue_name" }
                            }
                        }
                    ]
                };
                let catalogue_details = await invoke.makeHttpCall("post", "aggregateData", postdata5);
                if (catalogue_details && catalogue_details.data && catalogue_details.data.length) {
                    courseresponse.data.catalogue_name = catalogue_details.data[0].catalogue_name
                }
            }
            // ----------------- Get catalogue Name
            var course_category = courseresponse.data.course_category
            var course_type = courseresponse.data.course_type
            var freq_bought_together,people_also_viewed;
            if(!_.isEmpty(course_category)){
                var get_freq_bought = {
                    database: 'course',
                    model: 'courses',
                    docType: 1,
                    query: { course_category: course_category }
                };
                var freq_bought_response = await invoke.makeHttpCall("post", "readData", get_freq_bought);
                freq_bought_together = freq_bought_response.data;
            }            
            if(!_.isEmpty(course_type)){
                var people_viewed = {
                    database: 'course',
                    model: 'courses',
                    docType: 1,
                    query: { course_type: course_type }
                };
                var people_view_response = await invoke.makeHttpCall("post", "readData", people_viewed);
                 people_also_viewed = people_view_response.data;
            }
            courseresponse.data.frequently_bought_together = freq_bought_together;
            courseresponse.data.people_also_viewed = people_also_viewed;
            return courseresponse.data;
        }
        else {
            return false
        }
    }
    catch (err) {
        console.log(err);
    }
};

// gets total students enrolled for course
let getLearnerCountData = async (params) => {
    try {
        var postdata = {
            database: 'user',
            model: 'user_course_enrollment',
            docType: 1,
            query: [
                {
                    $match:
                    {
                        $and:
                            [
                                { is_active: true },
                                { status: true },
                                { course_id: params.course_id },
                                { status_reason: "Approved" }
                            ]
                    }
                },
                {
                    $group: {
                        _id: "$course_id",
                        count: { $sum: 1 }
                    }
                },
                { $project: { course_id: "$_id", count: 1, _id: 0 } }
            ]
        };
        let responsedata = await invoke.makeHttpCall("post", "aggregateData", postdata);
        if (responsedata && responsedata.data) {
            return ({ success: true, message: responsedata.data })
        } else {
            return false
        }
    } catch (error) {
        // Sonar qube fix --> error is returned instead of throw
        return error
        // throw error
    }
}

// gets course enrolled status
let getCourseEnrolledStatus = async (params) => {
    try {
        var postdata = {
            database: 'user',
            model: 'user_course_enrollment',
            docType: 1,
            query: [
                {
                    $match:
                    {
                        $and:
                            [
                                { is_active: true },
                                { status: true },
                                { course_id: params.course_id },
                                { user_id: params.user_id }
                            ]
                    }
                }
            ]
        };
        let responsedata = await invoke.makeHttpCall("post", "aggregateData", postdata);
        if (responsedata && responsedata.data) {
            return ({ success: true, message: responsedata.data })
        } else {
            return false
        }
    } catch (error) {
        // Sonar qube fix --> error is returned instead of throw
        return error
        // throw error
    }
}

// Learner Course
let usercourse = async (data) => {
    try {
        var postdata = {
            database: 'course',
            model: 'user_course_mapping',
            docType: 0,
            query: { user_id: data.user_id }
        };
        let responsedata = await invoke.makeHttpCall("post", "readData", postdata);
        let getCoursePlayerStatus = await getCoursePlayerStatusData(data)
        if (responsedata.data != "") {
            var response = responsedata.data.course_id;
            var coursedata = {
                database: 'course',
                model: 'courses',
                docType: 1,
                query: { course_id: {$in : response }}
            };
            let courseresponsedata = await invoke.makeHttpCall("post", "readData", coursedata);
            if (courseresponsedata.data.length > 0) {
                for (const iterator of courseresponsedata.data) {
                    if (getCoursePlayerStatus != false) {
                        var findCourseStatus = _.find(getCoursePlayerStatus.message, { course_id: iterator.course_id })
                        iterator.coursePlayerStatus = findCourseStatus
                    }   
                }
                return courseresponsedata.data;
            }
            else {
                return false
            }
        }
        else {
            return false
        }
    }
    catch (err) {
        console.log(err);
    }
};

let getCoursePlayerStatusData = async (params) => {
    try {
        var userdata = {
            database: 'user',
            model: 'users_v2',
            docType: 1,
            query: [                
                {$addFields:{user_objid:{$toString:"$_id"}}},
                {$match:{"user_objid" : params.user_id}},
                {$project:{
                    _id:0,
                    user_id:1
                    }}
                ]
        };
        let user_res_data = await invoke.makeHttpCall("post", "aggregateData", userdata);
        var postdata = {
            database: 'user',
            model: 'player_module_dtl',
            docType: 0,
            query: { user_id: user_res_data.data[0].user_id }
        };
        let responsedata = await invoke.makeHttpCall("post", "readData", postdata);
        if (responsedata.data && responsedata && responsedata.data) {
            return ({ success: true, message: responsedata.data })
        } else {
            return false
        }
    } catch (error) {
        // Sonar qube fix --> error is returned instead of throw
        return error
        // throw error
    }
}

let getallcategory = async (data) => {
    try {
        var return_arr = [];
        for (const iterator of data.group_id) {
            var postdata = {
                database: 'course',
                model: 'course_group_mapping',
                docType: 0,
                query: { group_id: iterator, is_active: true }
            };
            let responsedata = await invoke.makeHttpCall("post", "readData", postdata);
            if (responsedata.data != "") {
                var response = responsedata.data;
                var post_data = {
                    database: 'course',
                    model: 'course_category',
                    docType: 1,
                    query: [{ $match: { "category_id": { $in: response.category_id } } }]
                };
                let dataa = await invoke.makeHttpCall("post", "aggregateData", post_data);
                if (dataa.data != "") {
                    if (return_arr.length == 0) {
                        return_arr = dataa.data;
                    }
                    else {
                        for (const iteratora of dataa.data) {
                            var findCategoryStatus = _.find(return_arr, { category_id: iteratora.category_id })
                            if(findCategoryStatus == undefined){
                                return_arr.push(iteratora);
                            }
                        }
                    }
                }
            }
        }
        return return_arr;
    }
    catch (err) {
        console.log(err);
    }
};

let getsubcategory = async (data) => {
    try {
        var category_arr = [];
        var resp_arr = [];
        let matchArray = [{ $match: { "parent_category_id": { $in: [data.category_id] }, is_active: true } }]

        let isCategoryMappedForOrg = await getCategoryOrg(data);
        if(isCategoryMappedForOrg && isCategoryMappedForOrg.success && isCategoryMappedForOrg.categoryData
             && isCategoryMappedForOrg.categoryData.subCategory && isCategoryMappedForOrg.categoryData.subCategory.length) {
            matchArray = [
                { $match: { $and:[
                { "parent_category_id": { $in: [data.category_id] }},
                {sub_category_id:{$in: isCategoryMappedForOrg.categoryData.subCategory }},
                {is_active: true}] } },
            ]
        }
        var post_data = {
            database: 'course',
            model: 'course_sub_category',
            docType: 1,
            query: matchArray
        };
        let dataa = await invoke.makeHttpCall("post", "aggregateData", post_data);
        if (dataa.data != "") {
            for (const iterator of dataa.data) {
                category_arr.push(iterator.sub_category_id)
            }
            var check_course_count = {
                database: 'course',
                model: 'category_course_count',
                docType: 1,
                query: [{$match:{ input_id: {$in : category_arr} } }]
            }
            let resp_data = await invoke.makeHttpCall("post", "aggregateData", check_course_count);
            var count_data = resp_data.data;
            for (const iteratora of dataa.data) {
                var check_count = _.find(count_data, { input_id: iteratora.sub_category_id })
                if (check_count != undefined) {
                    iteratora.course_count = check_count.course_count
                }
                else {
                    iteratora.course_count = 0
                }   
            }
            var get_child_data = {
                database: 'course',
                model: 'course_super_sub_category',
                docType: 1,
                query: { is_active: true }
            };
            let res_data = await invoke.makeHttpCall("post", "readData", get_child_data);
            if (res_data.data.length > 0) {
                // Sonar qube fix --> check_child is defined but not used
                // var check_child = 
                await asyncLoop(dataa.data, async function (iterator, callback) {
                    var sub_category_data = iterator;
                    var super_sub_category_data = res_data.data;
                    var check_parent = _.find(super_sub_category_data, { parent_sub_category_id: [sub_category_data.sub_category_id] })
                    if (check_parent == undefined) {
                        sub_category_data.is_child = false
                    }
                    else {
                        sub_category_data.is_child = true
                    }
                    resp_arr.push(sub_category_data);
                    callback();
                }, async function (err) {
                    if (err) {
                        return err;
                    } else {
                        return resp_arr
                    }
                })
                if (resp_arr.length > 0) {
                    return resp_arr
                }
                else {
                    return [];
                }
            }else{
                return dataa.data
            }
        }
        else {
            return [];
        }
   
    }
    catch (err) {
        console.log(err);
    }
};

let getsupersubcategory = async (data) => {
    try {
        var category_arr = [];

        let matchArray = [{ $match: { "parent_sub_category_id": { $in: [data.sub_category_id] }, is_active: true } }]

        let isCategoryMappedForOrg = await getCategoryOrg(data);
        if(isCategoryMappedForOrg && isCategoryMappedForOrg.success && isCategoryMappedForOrg.categoryData
             && isCategoryMappedForOrg.categoryData.superSubCategory && isCategoryMappedForOrg.categoryData.superSubCategory.length) {
            matchArray = [
                { $match: { $and:[
                { "parent_sub_category_id": { $in: [data.sub_category_id] }},
                {super_sub_category_id:{$in: isCategoryMappedForOrg.categoryData.superSubCategory }},
                {is_active: true}] } },
            ]
        }

        var post_data = {
            database: 'course',
            model: 'course_super_sub_category',
            docType: 1,
            query: matchArray
        };
        let dataa = await invoke.makeHttpCall("post", "aggregateData", post_data);
        if (dataa.data != "") {
            for (const iterator of dataa.data) {
                category_arr.push(iterator.super_sub_category_id)
            }
            var check_course_count = {
                database: 'course',
                model: 'category_course_count',
                docType: 1,
                query: [{$match:{ input_id: {$in : category_arr} } }]
            }
            let resp_data = await invoke.makeHttpCall("post", "aggregateData", check_course_count);
            var count_data = resp_data.data;
            for (const iteratora of dataa.data) {
                var check_count = _.find(count_data, { input_id: iteratora.super_sub_category_id })
                if (check_count != undefined) {
                    iteratora.course_count = check_count.course_count
                }
                else {
                    iteratora.course_count = 0
                }   
            }
            return dataa.data
        }
        else {
            return [];
        }
    }
    catch (err) {
        console.log(err);
    }
};


let getsubcategorycourses = async (data) => {
    try {
        let matchArray = [];
        let isCategoryMappedForOrg;
        if(data.userId) isCategoryMappedForOrg = await getCategoryOrg(data);

        data.input_type.toLowerCase(); data.input_type.trim();
        var limit_record = 10;
        var skip_record = parseInt(data.pagenumber) * parseInt(limit_record);
        var query1;
        data.course_type = data.course_type.replace(/'/g, '"')
        data.course_type = JSON.parse(data.course_type);
        if(data.course_type.length > 0){
            data.course_type = data.course_type.toString();
            data.course_type = data.course_type.replace(/,/g, '","');
        }
        if (data.input_type == "catalogue") {
            if (data.pagenumber != "undefined") {
                // query1 = "select * from courses where catalogue_id rlike '[[:<:]]" + data.input_id + "[[:>:]]' and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC " + "limit " + limit_record + " OFFSET " + skip_record;
                if (data.course_type.length > 0 && data.search_string != "undefined"){
                    query1 = [{$match : {catalogue_id : data.input_id, course_name : {$regex : data.search_string, $options: 'i'}, course_type : {$in : [data.course_type]}, is_published : true, is_active : true}}, {$sort : {_id : -1}},{$skip : skip_record},{$limit : limit_record}]
                }
                else if(data.course_type.length > 0){
                    query1 = [{$match : {catalogue_id : data.input_id, course_type : {$in : [data.course_type]}, is_published : true, is_active : true}}, {$sort : {_id : -1}},{$skip : skip_record},{$limit : limit_record}]
                }
                else if(data.search_string != "undefined"){
                    query1 = [{$match : {catalogue_id : data.input_id, course_name : {$regex : data.search_string, $options: 'i'}, is_published : true, is_active : true}}, {$sort : {_id : -1}},{$skip : skip_record},{$limit : limit_record}]
                }
                else{
                    query1 = [{$match : {catalogue_id : data.input_id, is_published : true, is_active : true}}, {$sort : {_id : -1}},{$skip : skip_record},{$limit : limit_record}]
                }
            }
            else {
                if (data.course_type.length > 0 && data.search_string != "undefined"){
                    query1 = [{$match : {catalogue_id : data.input_id, course_name : {$regex : data.search_string, $options: 'i'}, course_type : {$in : [data.course_type]}, is_published : true, is_active : true}}, {$sort : {_id : -1}}]
                }
                else if(data.course_type.length > 0){
                    query1 = [{$match : {catalogue_id : data.input_id, course_type : {$in : [data.course_type]}, is_published : true, is_active : true}}, {$sort : {_id : -1}}]
                }
                else if(data.search_string != "undefined"){
                    query1 = [{$match : {catalogue_id : data.input_id, course_name : {$regex : data.search_string, $options: 'i'}, is_published : true, is_active : true}}, {$sort : {_id : -1}}]
                }
                else{
                    query1 = [{$match : {catalogue_id : data.input_id, is_published : true, is_active : true}}, {$sort : {_id : -1}}]
                }
            }
        }
        else {
            if (data.input_type == "category") {
                matchArray = [{category_id : data.input_id},{is_published : true},{is_active : true}];
            } else if (data.input_type == "subcategory") {
                matchArray = [{parent_sub_category_id : data.input_id},{is_published : true},{is_active : true}];
            } else if (data.input_type == "supersubcategory") {
                matchArray = [{super_sub_category_id : data.input_id},{is_published : true},{is_active : true}];
            } else {
                return "Invalid Input type"
            }

            if (data.course_type.length > 0 && data.search_string != "undefined"){
                matchArray.push({$or: [{course_name : {$regex : data.search_string, $options: 'i'}},{course_id : {$regex : data.search_string, $options: 'i'}}]})
                matchArray.push({course_type : {$regex : data.course_type}})
                // query1 = [{$match : {category_id : data.input_id, course_name : {$regex : data.search_string}, course_type : {$in : [data.course_type]}, is_published : true, is_active : true}}, {$sort : {_id : -1}},{$skip : skip_record},{$limit : limit_record}]
            }
            else if(data.course_type.length > 0){
                matchArray.push({course_type : {$regex : data.course_type}})
                // query1 = [{$match : {category_id : data.input_id, course_type : {$in : [data.course_type]}, is_published : true, is_active : true}}, {$sort : {_id : -1}},{$skip : skip_record},{$limit : limit_record}]
            }
            else if(data.search_string != "undefined"){
                matchArray.push({$or: [{course_name : {$regex : data.search_string, $options: 'i'}},{course_id : {$regex : data.search_string, $options: 'i'}}]})
                // query1 = [{$match : {category_id : data.input_id, course_name : {$regex : data.search_string}, is_published : true, is_active : true}}, {$sort : {_id : -1}},{$skip : skip_record},{$limit : limit_record}]
            }

            if(data.input_type == "category" && isCategoryMappedForOrg && isCategoryMappedForOrg.success && isCategoryMappedForOrg.categoryData){
                if(isCategoryMappedForOrg.categoryData.subCategory && isCategoryMappedForOrg.categoryData.subCategory.length) {
                    matchArray.push({parent_sub_category_id : {$in : isCategoryMappedForOrg.categoryData.subCategory}})
                }
                if(isCategoryMappedForOrg.categoryData.superSubCategory && isCategoryMappedForOrg.categoryData.superSubCategory.length) {
                    matchArray.push({super_sub_category_id : {$in : isCategoryMappedForOrg.categoryData.superSubCategory}})
                }
            } else if(data.input_type == "subcategory" && isCategoryMappedForOrg && isCategoryMappedForOrg.success && isCategoryMappedForOrg.categoryData){
                if(isCategoryMappedForOrg.categoryData.superSubCategory && isCategoryMappedForOrg.categoryData.superSubCategory.length) {
                    matchArray.push({super_sub_category_id : {$in : isCategoryMappedForOrg.categoryData.superSubCategory}})
                }
            }

            if (data.pagenumber != "undefined") {
                query1 = [{$match : {$and: matchArray }}, {$sort : {_id : -1}},{$skip : skip_record},{$limit : limit_record}]
            }
            else {
                query1 = [{$match : {$and: matchArray }}, {$sort : {_id : -1}}]
            }
        } 
        var check_course_count = {
            database: 'course',
            model: 'courses',
            docType: 1,
            query: query1
        }
        let resp_data = await invoke.makeHttpCall("post", "aggregateData", check_course_count);
        var rows = resp_data.data
        if (rows && rows.length) {
            const courseIds = rows.map((el)=>{                
                if(el.course_division != 'stepenglish'){
                    return el.course_id
                }
            })
            if(courseIds.length > 0){
                var courseTopicNdModule = {
                    database: 'wca',
                    model: 'module_details',
                    docType: 1,
                    query: [
                        { $match:{ courseid: { $in: courseIds }}},
                        {"$unwind":"$coursedetails"},
                        {"$unwind":"$coursedetails.moduledetails"},
                        {$group:{
                            _id:"$courseid",
                            course_topic_count: {$sum:1},
                            course_module_count :{$addToSet:"$coursedetails.modulename"}                 
                            }},
                        {"$project":{_id:0,"course_module_count":{"$size":"$course_module_count"},courseid:"$_id",course_topic_count:1}}
                    ]
                }
                let courseTopicNdModuleData = await invoke.makeHttpCall("post", "aggregateData", courseTopicNdModule);
                if(courseTopicNdModuleData && courseTopicNdModuleData.data && courseTopicNdModuleData.data.length) {
                    courseTopicNdModuleDetails = courseTopicNdModuleData.data
                }
                let getTopicNdModuleCountDet
                rows.forEach((el)=>{
                    if(el.course_division != 'stepenglish'){
                    getTopicNdModuleCountDet = courseTopicNdModuleDetails.find(f=> f.courseid == el.course_id)
                    el.course_topic_count = getTopicNdModuleCountDet ? getTopicNdModuleCountDet.course_topic_count : 'NA'
                    el.course_module_count = getTopicNdModuleCountDet ? getTopicNdModuleCountDet.course_module_count : 'NA'
                    }else{
                        el.course_topic_count = 'NA'
                        el.course_module_count = 'NA'
                    }
                })
            }
            
            if(data.input_type == "supersubcategory") {
                var courseSeq = {
                    database: 'course',
                    model: 'course_super_sub_category',
                    docType: 1,
                    query: {super_sub_category_id : data.input_id}
                }
                let courseSeqData = await invoke.makeHttpCall("post", "readData", courseSeq);
                if(courseSeqData && courseSeqData.data && courseSeqData.data.length && 
                    courseSeqData.data[0].sequence && courseSeqData.data[0].sequence.length) {
                        courseSeqData.data[0].sequence.map(function(myObj){
                            if(myObj && myObj.course_id){
                                var courseIndexValue =  _.findIndex(rows,{course_id : myObj.course_id});
                                if(courseIndexValue != -1){
                                    rows[courseIndexValue].order = myObj.order;
                                }
                            }
                        })
                    }
            }

            var sort_array = _.orderBy(rows, ['order'],['asc']);

            return sort_array;
        }
        else {
            return [];
        }
    }
    catch (err) {
        console.log(err);
    }
};

let getsubcategorycoursescount = async (data) => {
    try {
        let matchArray = [];
        let isCategoryMappedForOrg;
        if(data.userId) isCategoryMappedForOrg = await getCategoryOrg(data);

        var query2;
        if (data.input_type == "catalogue") {
            // query2 = "select count (*) as count from courses where catalogue_id rlike '[[:<:]]" + data.input_id + "[[:>:]]' and is_published = 1 and is_active = 1";
            if (data.course_type.length > 0 && data.search_string != "undefined"){
                // query2 = "select count (*) as count from courses where catalogue_id  rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_name REGEXP '^" + data.search_string + "' and course_type in (" + JSON.stringify(data.course_type) + ") and is_published = 1 and is_active = 1";
                query2 = [{$match : {catalogue_id : data.input_id, course_name : {$regex : data.search_string, $options: 'i'}, course_type : data.course_type, is_published : true, is_active : true}}]
            }
            else if(data.course_type.length > 0){
                // query2 = "select count (*) as count from courses where catalogue_id  rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_type in (" + JSON.stringify(data.course_type) + ") and is_published = 1 and is_active = 1";
                query2 = [{$match : {catalogue_id : data.input_id, course_type : data.course_type, is_published : true, is_active : true}}]
            }
            else if(data.search_string != "undefined"){
                // query2 = "select count (*) as count from courses where catalogue_id  rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_name REGEXP '^" + data.search_string + "' and is_published = 1 and is_active = 1";
                query2 = [{$match : {catalogue_id : data.input_id, course_name : {$regex : data.search_string, $options: 'i'}, is_published : true, is_active : true}}]
            }
            else{
                // query2 = "select count (*) as count from courses where catalogue_id rlike '[[:<:]]" + data.input_id + "[[:>:]]' and is_published = 1 and is_active = 1";
                query2 = [{$match : {catalogue_id : data.input_id, is_published : true, is_active : true}}]
            }
        } else {
            if (data.input_type == "category") {
                matchArray = [{category_id : data.input_id},{is_published : true},{is_active : true}];
            } else if (data.input_type == "subcategory") {
                matchArray = [{parent_sub_category_id : data.input_id},{is_published : true},{is_active : true}];
            } else if (data.input_type == "supersubcategory") {
                matchArray = [{super_sub_category_id : data.input_id},{is_published : true},{is_active : true}];
            }

            if (data.course_type.length > 0 && data.search_string != "undefined"){
                matchArray.push({$or: [{course_name : {$regex : data.search_string, $options: 'i'}},{course_id : {$regex : data.search_string, $options: 'i'}}]})
                matchArray.push({course_type : {$regex : data.course_type}})
            }
            else if(data.course_type.length > 0){
                matchArray.push({course_type : {$regex : data.course_type}})
            }
            else if(data.search_string != "undefined"){
                matchArray.push({$or: [{course_name : {$regex : data.search_string, $options: 'i'}},{course_id : {$regex : data.search_string, $options: 'i'}}]})
            }

            if(data.input_type == "category" && isCategoryMappedForOrg && isCategoryMappedForOrg.success && isCategoryMappedForOrg.categoryData){
                if(isCategoryMappedForOrg.categoryData.subCategory && isCategoryMappedForOrg.categoryData.subCategory.length) {
                    matchArray.push({parent_sub_category_id : {$in : isCategoryMappedForOrg.categoryData.subCategory}})
                }
                if(isCategoryMappedForOrg.categoryData.superSubCategory && isCategoryMappedForOrg.categoryData.superSubCategory.length) {
                    matchArray.push({super_sub_category_id : {$in : isCategoryMappedForOrg.categoryData.superSubCategory}})
                }
            } else if(data.input_type == "subcategory" && isCategoryMappedForOrg && isCategoryMappedForOrg.success && isCategoryMappedForOrg.categoryData){
                if(isCategoryMappedForOrg.categoryData.superSubCategory && isCategoryMappedForOrg.categoryData.superSubCategory.length) {
                    matchArray.push({super_sub_category_id : {$in : isCategoryMappedForOrg.categoryData.superSubCategory}})
                }
            }

            query2 = [{$match : { $and: matchArray }}]
        }
        // query2 = query2.replace(/\\/g,'');
        // const rows1 = await query(query2);
        var check_course_count = {
            database: 'course',
            model: 'courses',
            docType: 1,
            query: query2
        }
        let resp_data = await invoke.makeHttpCall("post", "aggregateData", check_course_count);
        var rows1 = resp_data.data
        if(rows1.length > 0){
            return rows1.length
        }
        else{
            return 0
        }
    }
    catch (err) {
        console.log(err);
    }
};


let allcourses = async (data) => {
    try {
        var postdata = {
            database: 'course',
            model: 'course_group_mapping',
            docType: 0,
            query: { group_id: data.group_id, is_active: true }
        };
        let responsedata = await invoke.makeHttpCall("post", "readData", postdata);
        var course_enrollment = {
            database: 'user',
            model: 'user_course_enrollment',
            docType: 1,
            query: { group_id: data.group_id }
        }
        let enroll_data = await invoke.makeHttpCall("post", "readData", course_enrollment);
        var enrollment_data = enroll_data.data;
        let resultData = {
            data: [],
            total_count: 0
        }
        if (responsedata.data != "") {
            var limit_record = 12;
            // calculation for offset record fetching frporom mysql procedure
            //var offset = ( parseInt(data.pagenumber) - 1 ) * parseInt(limit_record);
            var skip_record = parseInt(data.pagenumber) * parseInt(limit_record);
            var query_to;
            if(data.sort_type == "A-Z"){
                // query_to = "select * from courses where catalogue_id rlike '[[:<:]]" + responsedata.data.catalogue_id + "[[:>:]]' and is_published = 1 and is_active = 1 ORDER BY course_name ASC " + "limit " + limit_record + " OFFSET " + skip_record
                query_to = [{$match : {catalogue_id : responsedata.data.catalogue_id, is_published : true, is_active : true }},{$sort : {_id : 1}},{$skip : skip_record},{$limit : limit_record}]
            }
            else if(data.sort_type == "Z-A"){
                // query_to = "select * from courses where catalogue_id rlike '[[:<:]]" + responsedata.data.catalogue_id + "[[:>:]]' and is_published = 1 and is_active = 1 ORDER BY course_name DESC " + "limit " + limit_record + " OFFSET " + skip_record
                query_to = [{$match : {catalogue_id : responsedata.data.catalogue_id, is_published : true, is_active : true }},{$sort : {_id : -1}},{$skip : skip_record},{$limit : limit_record}]
            }
            else{
                // query_to = "select * from courses where catalogue_id rlike '[[:<:]]" + responsedata.data.catalogue_id + "[[:>:]]' and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC " + "limit " + limit_record + " OFFSET " + skip_record
                query_to = [{$match : {catalogue_id : responsedata.data.catalogue_id, is_published : true, is_active : true }},{$sort : {_id : 1}},{$skip : skip_record},{$limit : limit_record}]
            }
            // const rows = await query(query_to);
            var check_course_count = {
                database: 'course',
                model: 'courses',
                docType: 1,
                query: query_to
            }
            let resp_data = await invoke.makeHttpCall("post", "aggregateData", check_course_count);
            var rows = resp_data.data
            // const rows = await query("select * from courses where catalogue_id rlike '[[:<:]]" + responsedata.data.catalogue_id + "[[:>:]]' and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC " + "limit " + limit_record + " OFFSET " + skip_record);
            // var response = responsedata.data;
            // var array = [];
            // for (const iteratora of response.category_id) {
                //  const rows = await query("select * from courses where  is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC " + "limit " + limit_record + " OFFSET " + skip_record);  //category_id in ('[" + JSON.stringify(iteratora) + "]') and      
                // const asc = data.sort_type ?data.sort_type : 'A-Z'
                // let obj = {
                //     limit: limit_record,
                //     skip: skip_record,
                //     asc: asc
                // };
                // const rows = await callProcedureFunction(obj);
                //connection.end()
                if (rows.length > 0) {
                    for (const iterator of rows) {
                        var find_course_status = _.filter(enrollment_data,{course_id : iterator.course_id})
                        if(find_course_status.length > 0){
                            find_course_status = find_course_status[find_course_status.length - 1]
                            if(find_course_status.status == true && find_course_status.is_active == true){
                                iterator.enrollment_status = "approved"
                            }
                            else if(find_course_status.status == false && find_course_status.is_active == true){
                                iterator.enrollment_status = "pending"
                            }
                            else if(find_course_status.status == false && find_course_status.is_active == false){
                                iterator.enrollment_status = "rejected"
                            }
                        }
                        else{
                            iterator.enrollment_status = null
                        }
                        // iterator.author_details = JSON.parse(iterator.author_details);
                        // iterator.course_content_details = JSON.parse(iterator.course_content_details);
                        // iterator.parent_sub_category_id = JSON.parse(iterator.parent_sub_category_id);
                        // iterator.category_id = JSON.parse(iterator.category_id);
                        // iterator.coursepartner_details = JSON.parse(iterator.coursepartner_details);
                        // iterator.takeway_details = JSON.parse(iterator.takeway_details);
                        // iterator.pre_requisite = JSON.parse(iterator.pre_requisite)
                        // iterator.super_sub_category_id = JSON.parse(iterator.super_sub_category_id)
                        // iterator.catalogue_id = JSON.parse(iterator.catalogue_id)
                        //iterator.published_on = JSON.parse(iterator.published_on)
                    }
                    // if (array.length == 0) {
                    //     array = rows
                    // }
                    // else {
                    //     array.push.apply(array, rows);
                    // }
                    resultData.data = rows;
                    var check_count = {
                        database: 'course',
                        model: 'courses',
                        docType: 1,
                        query: [{$match : {catalogue_id : responsedata.data.catalogue_id, is_published : true, is_active : true}}]
                    }
                    let count_data = await invoke.makeHttpCall("post", "aggregateData", check_count);
                    resultData.total_count = count_data.data.length
                    // resultData.total_count = (await query("select count(*) as count from courses where catalogue_id rlike '[[:<:]]" + responsedata.data.catalogue_id + "[[:>:]]' and is_published = 1 and is_active = 1"))[0].count || 0;
                }
            // }
            // return rows
            return resultData;
        }
        else {
            return resultData;
        }
    }
    catch (err) {
        console.log(err);
    }
};

let callProcedureFunction = async (params)=>{
    return new Promise((resolve,reject)=>{
        mySqlPro.invokeAllCourses(params, connection, function(err, data) {
            if (err) {
                reject(err)
            } else {
                resolve(data);
            }
        })
    })
}

let track_course_dtl = async (params) => {
    try {
        var postdata = {
            database: 'course',
            model: 'course_group_mapping',
            url: process.env.DB_URL,
            client: "user_course_mapping",
            docType: 1,
            query: [
                {$match:{user_id:params.user_obj_id}},
                                         {$lookup:{
                                         from: "wishlist",
                                         let: {id: "$user_id"},
                                         pipeline: [{$match:{"is_active" : true,"$expr": { "$eq": [ "$user_id", "$$id" ] }}},{$sort:{created_on:-1}}],
                                         as: "wishlist_dtl"
                                         }},
                                         { $unwind: { path: "$wishlist_dtl", preserveNullAndEmptyArrays: true } },
                                          { $unwind: { path: "$course_id", preserveNullAndEmptyArrays: true } },
                                         { "$group": {"_id": "$_id",
                                          "course_enrolled": { "$addToSet":"$course_id"},
                                          "wishlist_added":{"$addToSet":{
                                                  "course_id" : "$wishlist_dtl.course_id",
                                                   "created_on" : "$wishlist_dtl.created_on"
                                              }},   
                                             }}
                ]
        };
        let responsedata = await invoke.makeHttpCall("post", "aggregate", postdata);
        if (responsedata.data && responsedata && responsedata.data) {
            return  responsedata.data;
        } else {
            return false
        }
    } catch (error) {
        // Sonar qube fix --> error is returned instead of throw
        return error
        // throw error
    }
};

let coursescreatedbyme = async (data) => { 
    try {
        var check_count = {
            database: 'course',
            model: 'courses',
            docType: 1,
            query: [{$match : {admin_id : data.user_id =='undefined' ? {$exists:true} : data.user_id , is_active : false}}]
        }
        if(data.searchString != undefined && data.searchString != "undefined"){
            check_count.query.push({$match : {course_name : {$regex : data.searchString, $options: 'i'}}})
        }
        if(data.pagenumber != "undefined"){
            var limit_record = 12;
            var skip_record = parseInt(data.pagenumber) * parseInt(limit_record);
            check_count.query.push({ $sort: {updated_at : -1} }, { "$skip": skip_record }, { "$limit": limit_record })
        }
        let count_data = await invoke.makeHttpCall("post", "aggregateData", check_count);
        return count_data.data;
    }
    catch (err) {
        console.log(err);
    }
}
let coursespublishedbyme = async (data) => { 
    try {
        var limit_record = 12;
        var skip_record = parseInt(data.pagenumber) * parseInt(limit_record);
        var check_count = {
            database: 'course',
            model: 'courses',
            docType: 1,
            query: [{ $match: { is_published: true, is_active: true } }, { $sort: { _id: -1 } }, { "$skip": skip_record }, { "$limit": limit_record }]
        }
        if( data.admin_id != "undefined"){
            check_count.query = [{ $match: { admin_id: data.admin_id, is_published: true, is_active: true } }, { $sort: { _id: -1 } }, { "$skip": skip_record }, { "$limit": limit_record }]
        }
        if(data.pagenumber == 'all'){
            check_count.query = [{ $match: { is_published: true, is_active: true } }, { $sort: { _id: -1 } }, { $project : { course_name : 1, course_id:1, _id:0}}]
        }
        let count_data = await invoke.makeHttpCall("post", "aggregateData", check_count);        
        return count_data.data;
    }
    catch (err) {
        console.log(err);
    }
}
let publishcourse = async (data) => {
    try {
        var postdata = {
            database: 'course',
            model: 'courses',
            docType: 0,
            query: { course_id: data.course_id }
        };
        let responsedata = await invoke.makeHttpCall("post", "readData", postdata);
        if (responsedata.data.version == "" || responsedata.data.version == null) {
            responsedata.data.version = 1
        }
        else {
            responsedata.data.version = parseInt(responsedata.data.version) + 1
        }
            if (data.is_published == true) {
                data.is_published = 1
                if (data.level == "1") {
                    if (responsedata.data.category_id != "" && responsedata.data.category_id != [] && responsedata.data.category_id != null) {
                        if (responsedata.data.category_id.includes(data.category_id) == false) {
                            responsedata.data.category_id.push(data.category_id);
                            data.category_id = JSON.stringify(responsedata.data.category_id)
                        }
                        else {
                            const filteredItems = responsedata.data.category_id.filter(item => item !== data.category_id);
                            filteredItems.push(data.category_id);
                            responsedata.data.category_id = filteredItems
                            data.category_id = JSON.stringify(responsedata.data.category_id)
                        }
                    }
                    else {
                        responsedata.data.category_id = [];
                        responsedata.data.category_id.push(data.category_id);
                        data.category_id = JSON.stringify(responsedata.data.category_id)
                    }
                    if(responsedata.data != undefined){
                        responsedata.data.is_published = data.is_published;
                        responsedata.data.is_active = true;
                        responsedata.data.updated_at = new Date();
                        responsedata.data.published_on = new Date();
                        responsedata.data.published_by = data.published_by
                        responsedata.data.published_on_date = moment(new Date()).format('YYYY-MM-DD hh:mm:ss');
                        responsedata.data.isTesting = data.isTesting
                    }
                    // Sonar qube fix --> registration_responseEls is defined but not used
                    // var registration_responseEls = 
                    await elsService.courseRestructure(responsedata.data,'courses','courses',data);
                }
                else if (data.level == "2") {
                    if (responsedata.data.category_id != "" && responsedata.data.category_id != [] && responsedata.data.category_id != null) {
                        if (responsedata.data.category_id.includes(data.category_id) == false) {
                            responsedata.data.category_id.push(data.category_id);
                            data.category_id = JSON.stringify(responsedata.data.category_id)
                        }
                        else {
                            const filteredItems = responsedata.data.category_id.filter(item => item !== data.category_id);
                            filteredItems.push(data.category_id);
                            responsedata.data.category_id = filteredItems
                            data.category_id = JSON.stringify(responsedata.data.category_id)
                        }
                    }
                    else {
                        responsedata.data.category_id = [];
                        responsedata.data.category_id.push(data.category_id);
                        data.category_id = JSON.stringify(responsedata.data.category_id)
                    }
                    if (responsedata.data.parent_sub_category_id != "" && responsedata.data.parent_sub_category_id != [] && responsedata.data.parent_sub_category_id != null) {
                        if (responsedata.data.parent_sub_category_id.includes(data.sub_category_id) == false) {
                            responsedata.data.parent_sub_category_id.push(data.sub_category_id);
                            data.sub_category_id = JSON.stringify(responsedata.data.parent_sub_category_id)
                        }
                        else {
                            const filteredItems = responsedata.data.parent_sub_category_id.filter(item => item !== data.sub_category_id);
                            filteredItems.push(data.sub_category_id);
                            responsedata.data.sub_category_id = filteredItems
                            data.sub_category_id = JSON.stringify(responsedata.data.parent_sub_category_id)
                        }
                    }
                    else {
                        responsedata.data.parent_sub_category_id = [];
                        responsedata.data.parent_sub_category_id.push(data.sub_category_id);
                        data.sub_category_id = JSON.stringify(responsedata.data.parent_sub_category_id)
                    }
                    if(responsedata.data != undefined){
                        responsedata.data.is_published = data.is_published;
                        responsedata.data.is_active = true;
                        responsedata.data.updated_at = new Date();
                        responsedata.data.published_on = new Date();
                        responsedata.data.published_by = data.published_by
                        responsedata.data.isTesting = data.isTesting
                        responsedata.data.published_on_date = moment(new Date()).format('YYYY-MM-DD hh:mm:ss');
                    }
                    // Sonar qube fix --> registration_responseEls is defined but not used
                    // var registration_responseEls = 
                    await elsService.courseRestructure(responsedata.data,'courses','courses',data);
                }
                else if (data.level == "3") {
                    if (responsedata.data.category_id != "" && responsedata.data.category_id != [] && responsedata.data.category_id != null) {
                        if (responsedata.data.category_id.includes(data.category_id) == false) {
                            responsedata.data.category_id.push(data.category_id);
                            data.category_id = JSON.stringify(responsedata.data.category_id)
                        }
                        else {
                            const filteredItems = responsedata.data.category_id.filter(item => item !== data.category_id);
                            filteredItems.push(data.category_id);
                            responsedata.data.category_id = filteredItems
                            data.category_id = JSON.stringify(responsedata.data.category_id)
                        }
                    }
                    else {
                        responsedata.data.category_id = [];
                        responsedata.data.category_id.push(data.category_id);
                        data.category_id = JSON.stringify(responsedata.data.category_id)
                    }
                    if (responsedata.data.parent_sub_category_id != "" && responsedata.data.parent_sub_category_id != [] && responsedata.data.parent_sub_category_id != null) {
                        if (responsedata.data.parent_sub_category_id.includes(data.sub_category_id) == false) {
                            responsedata.data.parent_sub_category_id.push(data.sub_category_id);
                            data.sub_category_id = JSON.stringify(responsedata.data.parent_sub_category_id)
                        }
                        else {
                            const filteredItems = responsedata.data.parent_sub_category_id.filter(item => item !== data.sub_category_id);
                            filteredItems.push(data.sub_category_id);
                            responsedata.data.sub_category_id = filteredItems
                            data.sub_category_id = JSON.stringify(responsedata.data.parent_sub_category_id)
                        }
                    }
                    else {
                        responsedata.data.parent_sub_category_id = [];
                        responsedata.data.parent_sub_category_id.push(data.sub_category_id);
                        data.sub_category_id = JSON.stringify(responsedata.data.parent_sub_category_id)
                    }
                    if (responsedata.data.super_sub_category_id != "" && responsedata.data.super_sub_category_id != [] && responsedata.data.super_sub_category_id != null) {
                        if (responsedata.data.super_sub_category_id.includes(data.super_sub_category_id) == false) {
                            responsedata.data.super_sub_category_id.push(data.super_sub_category_id);
                            data.super_sub_category_id = JSON.stringify(responsedata.data.super_sub_category_id)
                        }
                        else {
                            const filteredItems = responsedata.data.super_sub_category_id.filter(item => item !== data.super_sub_category_id);
                            filteredItems.push(data.super_sub_category_id);
                            responsedata.data.super_sub_category_id = filteredItems
                            data.super_sub_category_id = JSON.stringify(responsedata.data.super_sub_category_id)
                        }
                    }
                    else {
                        responsedata.data.super_sub_category_id = [];
                        responsedata.data.super_sub_category_id.push(data.super_sub_category_id);
                        data.super_sub_category_id = JSON.stringify(responsedata.data.super_sub_category_id)
                    }
                    if(responsedata.data != undefined){
                        responsedata.data.is_published = data.is_published;
                        responsedata.data.is_active = true;
                        responsedata.data.updated_at = new Date();
                        responsedata.data.published_on = new Date();
                        responsedata.data.published_by = data.published_by
                        responsedata.data.published_on_date = moment(new Date()).format('YYYY-MM-DD hh:mm:ss');
                        responsedata.data.isTesting = data.isTesting
                    }
                    // Sonar qube fix --> registration_responseEls is defined but not used
                    // var registration_responseEls = 
                    await elsService.courseRestructure(responsedata.data,'courses','courses',data);
                }
                // if LTI Course, Data will into WCA module_details collection
                if(responsedata.data.course_url_type == 'LTITool1234'){
                    var postdata = {
                        database: 'wca',
                        model: 'module_details',
                        docType: 1,
                        query: [
                            {$match: {courseid: data.course_id}},
                            {$unwind: "$coursedetails"}
                        ]
                    };
                    let wcaData = await invoke.makeHttpCall("post", "aggregateData", postdata);
                    if (wcaData && wcaData.data.length == 0) {
                        //
                        let coursedetails = [{
                            "id" : 2222,
                            "week" : 1,
                            "moduledetails" : [
                                {
                                    "topicname" : responsedata.data.course_name,
                                    "link" : "/",
                                    "topicstatus" : "true",
                                    "estimated_time" : "00:00:00",
                                    "id" : 1111,
                                    "parent" : 2222,
                                }
                            ],
                            "modulename" : responsedata.data.course_name,
                            "modulestatus" : "true"
                        }]
                        var postdata = {
                            database: 'wca',
                            model: 'module_details',
                            docType: 1,
                            query: {
                                "filter" : {courseid: data.course_id},
                                "update": { $push:{ coursedetails: coursedetails }}
                            }
                        };
                        let wcareadData = await invoke.makeHttpCall("post", "insert", postdata);
                    }
                }
                //code end
            }
            else if (data.is_published == false) {
                data.is_published = 0
                // var query_a = "update courses set is_published = " + data.is_published + ", is_active = 0, updated_at = " + JSON.stringify(new Date())+ " where course_id = " + JSON.stringify(data.course_id) + ";"
                responsedata.data.is_published = data.is_published
                responsedata.data.updated_at = new Date()
                responsedata.data.published_on = new Date()
                responsedata.data.published_by = data.published_by
                responsedata.data.published_on_date = moment(new Date()).format('YYYY-MM-DD hh:mm:ss')
                responsedata.data.isTesting = data.isTesting
                // Sonar qube fix --> registration_responseEls is defined but not used
                // var registration_responseEls = 
                await elsService.courseRestructure(responsedata.data,'courses','courses',data);
            }
            var update_data = {
                database: 'course',
                model: 'courses',
                docType: 1,
                query: {
                    "filter": { "course_id": responsedata.data.course_id },
                    "update": responsedata.data
                }
            };
            let updatecourse = await invoke.makeHttpCall("post", "insert", update_data);
            let parent_sub_category_id_val = updatecourse.data.parent_sub_category_id.pop();
            let super_sub_category_id_val = updatecourse.data.super_sub_category_id.pop();
            //commented by rajesh ranjan 
            //wrongly this code came from beta to alfa branch
            /*let WEBPORTAL_JSONDATA = {
                "course_name": updatecourse.data.course_name,
                "course_description": updatecourse.data.course_description,
                "rating": updatecourse.data.rating,
                "course_language": updatecourse.data.course_language,
                "parent_sub_category_id": parent_sub_category_id_val,
                "super_sub_category_id": super_sub_category_id_val,
                "course_id": updatecourse.data.course_id,
                "author_details": updatecourse.data.author_details,
                "course_img_url": updatecourse.data.course_img_url,
                "price": updatecourse.data.price
            }
            let senddata = await sendpublisheddata(WEBPORTAL_JSONDATA);*/
            // Sonar qube fix --> returns only variable instead of boolean in if else conditions
            var result;
            if (updatecourse.data != "") {
                result = true
            }
            else {
                result = false
            }
            return result;
    }
    catch (err) {
        console.log(err);
    }
}
let sendpublisheddata = async (data) => {
    try {
        let DRUPAL_URL = 'http://13.84.132.120/portal/web/api/create_products';
        const response = await fetch(DRUPAL_URL, {
            method: 'POST',
            body: JSON.stringify(data),
            headers: {
                "content-type": "application/json"
            }
        });
        const value = await response.json();
               return value

    } catch (err) {
        console.log(err);
    }

}

let draftcourse = async (data) => { 
    try {
        var limit_record = 12;
        var skip_record = parseInt(data.pagenumber) * parseInt(limit_record);
        var check_count = {
            database: 'course',
            model: 'courses',
            docType: 1,
            query: [{ $match: { is_published: { $ne: true} } }, { $sort: { updated_at: -1 } }, { "$skip": skip_record }, { "$limit": limit_record }]
        }

        if( data.admin_id != "undefined"){
            check_count.query = [{ $match: { admin_id: data.admin_id, is_published: { $ne: true} } }, { $sort: { updated_at: -1 } }, { "$skip": skip_record }, { "$limit": limit_record }]
        }

        // if(data.admin_id == "undefined"){
        //     check_count.query[0] = { $match: {is_active: false } }
        // }else if( data.admin_id == undefined){
        //     check_count.query[0] = { $match: {is_active: false } }
        // }else{
        //     check_count.query[0] = { $match: { admin_id : data.admin_id, is_active: false } }
        // }
        // if(data.searchString != undefined && data.admin_id == "undefined"){
        //     check_count.query = [{ $match: { is_active: false } }, { $match: { $or: [{ "course_name": { "$regex": data.searchString, "$options": "i" } }]}}, { $sort: { _id: -1 } }, { "$skip": skip_record }, { "$limit": limit_record }]
        // }else if(data.searchString != "" && data.admin_id == undefined){
        //     check_count.query = [{ $match: { is_active: false } }, { $match: { $or: [{ "course_name": { "$regex": data.searchString, "$options": "i" } }]}}, { $sort: { _id: -1 } }, { "$skip": skip_record }, { "$limit": limit_record }]
        // }else{
        //     check_count.query = [{ $match: {  is_active: false } }]
        // }
        let count_data = await invoke.makeHttpCall("post", "aggregateData", check_count);
        return count_data.data
    }
    catch (err) {
        console.log(err);
    }
};
let coursescreatedbymecount = async (data) => { 
    try {
        var check_count = {
            database: 'course',
            model: 'courses',
            docType: 1,
            query: [{ $match: { admin_id : data.user_id =='undefined' ? {$exists:true} : data.user_id, is_active : false } }]
        }
        if(data.searchString != undefined && data.searchString != "undefined"){
            check_count.query = [{ $match: { admin_id : data.user_id =='undefined' ? {$exists:true}:data.user_id, is_active : false } }, { $match: { $or: [{ "course_name": { "$regex": data.searchString, "$options": "i" } }]}}]
        }
        let count_data = await invoke.makeHttpCall("post", "aggregateData", check_count);
        return count_data.data.length
    }
    catch (err) {
        console.log(err);
    }
}
let coursespublishedbymecount = async (data) => { 
    try {
        var check_count = {
            database: 'course',
            model: 'courses',
            docType: 1,
            query: [{ $match: { is_published: true, is_active: true } }]
        }
        if(data.admin_id != "undefined"){
            check_count.query = [{ $match: { admin_id : data.admin_id, is_published: true, is_active: true } }]
        }else{
            check_count.query = [{ $match: { is_published: true, is_active: true } }]
        }
        let count_data = await invoke.makeHttpCall("post", "aggregateData", check_count);
        return count_data.data.length
    }
    catch (err) {
        console.log(err);
    }
}
let draftcoursecount = async (data) => { 
    try {
        var check_count = {
            database: 'course',
            model: 'courses',
            docType: 1,
            query: [{ $match: { is_published: { $ne: true} } }, { $sort: { _id: -1 } }]
        }

        if( data.admin_id != "undefined"){
            check_count.query = [{ $match: { admin_id: data.admin_id, is_published: { $ne: true} } }]
        }
        
        // if( data.admin_id == undefined){
        //     check_count.query[0] = { $match: { is_active: false } }
        // }else if(data.admin_id == "undefined"){
        //     check_count.query[0] = { $match: { is_active: false } }
        // }else{
        //     check_count.query[0] = { $match: { admin_id : data.admin_id, is_active: false } }
        // }
        // if(data.searchString != undefined && data.admin_id == "undefined"){
        //     check_count.query = [{ $match: {  is_active: false } }, { $match: { $or: [{ "course_name": { "$regex": data.searchString, "$options": "i" } }]}}]
        // }else if(data.admin_id == "undefined" && data.admin_id == undefined){
        //     check_count.query = [{ $match: {  is_active: false } }]
        // }
        let count_data = await invoke.makeHttpCall("post", "aggregateData", check_count);
        return count_data.data.length
    }
    catch (err) {
        console.log(err);
    }
}

let default_category = async () => {
    try {
        var sub_category_arr = [];
        var readdata = {
            database: 'course',
            model: 'course_group_mapping',
            docType: 0,
            query: { group_id: "1" }
        };
        let res_data = await invoke.makeHttpCall("post", "readData", readdata);
        // Sonar qube fix --> response declared globally
        var response;
        if (res_data.data != "") {
            var category_data = res_data.data.category_id;
            var get_subcategory = {
                database: 'course',
                model: 'course_sub_category',
                docType: 1,
                query: [{ $match: { parent_category_id: { $in: category_data } } }, { $project: { "sub_category_id": 1 } }]
            }
            let resp_data = await invoke.makeHttpCall("post", "aggregateData", get_subcategory);
            if (resp_data.data.length > 0) {
                var sub_category_data = resp_data.data
                for (const iterator of sub_category_data) {
                    sub_category_arr.push(iterator.sub_category_id);
                }
            }
            response = {
                category_id: category_data,
                sub_category_id: sub_category_arr
            }
            return response
        }
        else {
            response = {
                category_id: [],
                sub_category_id: []
            }
            return response
        }
    }
    catch (err) {
        console.log(err);
    }
}
let getCategoryOrg = async (data) => {
    try {
        var post_data = {
            database: 'user',
            model: 'users_v2',
            docType: 1,
            query: [
                { $match: { "user_id": data.userId } },
                {
                    $lookup: {
                        from: "organization",
                        localField: "username",
                        foreignField: "admin_details.admin_username",
                        as: "orgdetail"
                    }
                },
                { $unwind: { path: "$orgdetail" } },
                {
                    $graphLookup: {
                        from: "organization",
                        startWith: "$username",
                        connectFromField: "admin_details.admin_username",
                        connectToField: "admin_details.admin_username",
                        depthField: "100",
                        as: "children",
                        // restrictSearchWithMatch: { "type" : "organization" }
                    }
                },
                { $unwind: { path: "$children" } }
            ]
        };
        let response = await invoke.makeHttpCall("post", "aggregateData", post_data);
        if(response && response.data && response.data.length && response.data[0].children && 
            response.data[0].orgdetail && response.data[0].orgdetail.group_details) {
            // response.data[0].children.category && response.data[0].children.category.length) {
            var superadmin = response.data[0].full_name.toLowerCase()== 'superadmin';            
            if(superadmin) {
                return{ success :false };
            } else {
                return { success: true, categoryData : response.data[0].children}
            }
        } else {
            return{ success :false };
        }
    } catch (error) {
        return{ success :false };
    }
}
let getcategoryadmin = async (data) => {
    try {
        var category_arr = [];
        var resp_arr = [];
        var limit_record = 20;
        var skip_record = parseInt(data.pagenumber) * parseInt(limit_record);
        let array;
        let isCategoryMappedForOrg = await getCategoryOrg(data);
        if(isCategoryMappedForOrg && isCategoryMappedForOrg.success && isCategoryMappedForOrg.categoryData
            && isCategoryMappedForOrg.categoryData.category && isCategoryMappedForOrg.categoryData.category.length) {
            if(data.searchString!='undefined'){ 
                array = [
                    {$match:{category_id:{$in:isCategoryMappedForOrg.categoryData.category}}},
                    { $match: { "is_active": true ,'category_name': { $regex:  data.searchString, $options: 'i'} }}, 
                { "$sort": { "_id": -1 } },
                 { "$skip": skip_record }, { "$limit": limit_record }]
            }else{
                array = [
                { $match: {$and : [{category_id:{$in:isCategoryMappedForOrg.categoryData.category}},{ "is_active": true }] }}, 
                { "$sort": { "_id": -1 } }, 
                { "$skip": skip_record }, { "$limit": limit_record }]
            }
        } else {
            if(data.searchString!='undefined' && !isCategoryMappedForOrg.success){
                array = [{ $match: { "is_active": true ,'category_name': { $regex:  data.searchString, $options: 'i'} }}, { "$sort": { "_id": -1 } },
                 { "$skip": skip_record }, { "$limit": limit_record }]
            }else{
                array = [{ $match: { "is_active": true } }, { "$sort": { "_id": -1 } }, 
                { "$skip": skip_record }, { "$limit": limit_record }]

                if(data.userId && isCategoryMappedForOrg.success){
                    var post_data = {
                        database: 'user',
                        model: 'users_v2',
                        docType: 1,
                        query: [
                            {
                              '$match': {
                                'user_id': data.userId, 
                                'is_admin': true
                              }
                            }, {
                              '$lookup': {
                                'from': 'organization', 
                                'localField': 'emailObject.email', 
                                'foreignField': 'admin_details.admin_email', 
                                'as': 'organization'
                              }
                            }, {
                              '$addFields': {
                                '_idd': {'$cond': [{'$size': '$organization'}, {'$toString': '$_id'}, ''] }
                              }
                            }
                          ]
                    };
                    let dataa = await invoke.makeHttpCall("post", "aggregateData", post_data);
                    data.creator_id = dataa?.data[0]?._idd
                    array = [{'$match': { is_active: true , creator_id : data.creator_id ?? "",'category_name': { $regex:  data.searchString == 'undefined' ? '' : data.searchString, $options: 'i'} }},
                             { "$sort": { "_id": -1 } }, 
                             { "$skip": skip_record }, { "$limit": limit_record }]
                }
            }
        }

        var post_data = {
            database: 'course',
            model: 'course_category',
            docType: 1,
            query: array
        };
        let dataa = await invoke.makeHttpCall("post", "aggregateData", post_data);
        if (dataa.data.length > 0) {
            for (const iterator of dataa.data) {
                category_arr.push(iterator.category_id)
            }
            var check_course_count = {
                database: 'course',
                model: 'category_course_count',
                docType: 1,
                query: [{$match:{ input_id: {$in : category_arr} } }]
            }
            let resp_data = await invoke.makeHttpCall("post", "aggregateData", check_course_count);
            var count_data = resp_data.data;
            for (const iteratora of dataa.data) {
                var check_count = _.find(count_data, { input_id: iteratora.category_id })
                if (check_count != undefined) {
                    iteratora.course_count = check_count.course_count
                }
                else {
                    iteratora.course_count = 0
                }   
            }
            var get_child_data = {
                database: 'course',
                model: 'course_sub_category',
                docType: 1,
                query: { is_active: true }
            };
            let res_data = await invoke.makeHttpCall("post", "readData", get_child_data);
            if (res_data.data.length > 0) {
                // Sonar qube fix --> check_child is defined but not used
                // var check_child = 
                await asyncLoop(dataa.data, async function (iterator, callback) {
                    var category_data = iterator;
                    var sub_category_data = res_data.data;
                    var check_parent = _.find(sub_category_data, { parent_category_id: [category_data.category_id] })
                    if (check_parent == undefined) {
                        category_data.is_child = false
                    }
                    else {
                        category_data.is_child = true
                    }
                    resp_arr.push(category_data);
                    callback();
                }, async function (err) {
                    if (err) {
                        return err;
                    } else {
                        return resp_arr
                    }
                })
                if (resp_arr.length > 0) {
                    return resp_arr
                }
                else {
                    return [];
                }
            }
        }
        else {
            return [];
        }
    }
    catch (err) {
        console.log(err);
    }
};

// gets all level 1 category list
let getCategoryList = async () => {
    try {
        var post_data = {
            database: 'course',
            model: 'course_category',
            docType: 1,
            query: [
                { $match: { "is_active": true} },
                {$project:{created_on:0,updated_on:0,created_by:0,is_active:0}}
            ]
        };
        let dataa = await invoke.makeHttpCall("post", "aggregateData", post_data);
        return dataa.data
    }
    catch (err) {
        console.log(err);
    }
};

// gets all level 2 category list
let getSubCategoryList = async () => {
    try {
        var post_data = {
            database: 'course',
            model: 'course_sub_category',
            docType: 1,
            query: [
                { $match: { "is_active": true } },
                {$project:{created_on:0,updated_on:0,created_by:0,is_active:0}}
            ]
        };
        let dataa = await invoke.makeHttpCall("post", "aggregateData", post_data);
        return dataa.data
    }
    catch (err) {
        console.log(err);
    }
};

// gets all level 3 category list
let getSuperSubCategoryList = async () => {
    try {
        var postdata = {
            database: 'course',
            model: 'course_super_sub_category',
            docType: 1,
            query: [
                { $match: { "is_active": true } },
                {$project:{created_on:0,updated_on:0,created_by:0,is_active:0}}
            ]
        }
        let responsedata = await invoke.makeHttpCall("post", "aggregateData", postdata);
        return responsedata.data;
    }
    catch (err) {
        console.log(err);
    }
};
let courseCreationInES=async(params)=>{
    try {
        // params.author_details = JSON.parse(params.author_details);
        // params.pre_requisite = JSON.parse(params.pre_requisite);
        // params.course_content_details = JSON.parse(params.course_content_details);
        // params.parent_sub_category_id = JSON.parse(params.parent_sub_category_id);
        // params.category_id = JSON.parse(params.category_id);
        // params.super_sub_category_id = JSON.parse(params.super_sub_category_id)
        // params.coursepartner_details = JSON.parse(params.coursepartner_details);
        // params.takeway_details = JSON.parse(params.takeway_details);
        let responsedata = await invoke.elasticCall("post", "indexing", params); 
        // Sonar qube fix --> if and else returns same response
        if(responsedata.data.success&&responsedata){ 
            return responsedata.data; 
        }else{ 
            // return responsedata.data; 
            return responsedata 
        }
        
    } catch (error) { 
        return {success:false,message:error} 
    }
}
let courseUpdationInES=async(params)=>{
    try {
        // params.author_details = JSON.parse(params.author_details);
        // params.pre_requisite = JSON.parse(params.pre_requisite);
        // params.course_content_details = JSON.parse(params.course_content_details);
        // params.parent_sub_category_id = JSON.parse(params.parent_sub_category_id);
        // params.category_id = JSON.parse(params.category_id);
        // params.super_sub_category_id = JSON.parse(params.super_sub_category_id)
        // params.coursepartner_details = JSON.parse(params.coursepartner_details);
        // params.takeway_details = JSON.parse(params.takeway_details);
        let responsedata = await invoke.elasticCall("post", "indexing", params); 
        // Sonar qube fix --> if and else returns same response
        if(responsedata.data.success&&responsedata){ 
            return responsedata.data; 
        }else{ 
            // return responsedata.data; 
            return responsedata 
        }
        
    } catch (error) { 
        return {success:false,message:error} 
    }
}
let update_course_count = async (data) => {
    try {
        var inputid = [];
        if (data.level == "1") {
            inputid.push(data.category_id)
        }
        else if (data.level == "2") {
            inputid.push(data.category_id)
            inputid.push(data.sub_category_id)
        }
        else if (data.level == "3") {
            inputid.push(data.category_id)
            inputid.push(data.sub_category_id)
            inputid.push(data.super_sub_category_id)
        }
        for (const iteratora of inputid) {
            var postdata = {
                database: 'course',
                model: 'category_course_count',
                docType: 1,
                query: [{ $match: { input_id: { $in: [iteratora] } } }]
            }
            let responsedata = await invoke.makeHttpCall("post", "aggregateData", postdata);
            if (responsedata.data.length == 0) {
                var data_to_insert = {
                    input_id: iteratora,
                    course_id: [data.course_id],
                    course_count: 1,
                    created_on: new Date(),
                    updated_on: new Date(),
                    is_active: true
                }
                var insert_data = {
                    database: 'course',
                    model: 'category_course_count',
                    docType: 0,
                    query: data_to_insert
                }
                // Sonar qube fix --> insertdata is defined but not used
                // let insertdata = 
                await invoke.makeHttpCall("post", "insert", insert_data);
            }
            else {
                for (const iterator of responsedata.data) {
                    if (iterator.course_id.includes(data.course_id) == false) {
                        iterator.course_count = iterator.course_count + 1
                        iterator.course_id.push(data.course_id);
                        var post_dataa = {
                            database: 'course',
                            model: 'category_course_count',
                            docType: 1,
                            query: {
                                "filter": { "input_id": iterator.input_id },
                                "update": { course_id: iterator.course_id, course_count: iterator.course_count, updated_on : new Date() }
                            }
                        }
                        // Sonar qube fix --> responseadata is defined but not used
                        // let responseadata = 
                        await invoke.makeHttpCall("post", "insert", post_dataa);
                    }
                }
            }
        }
    } catch (error) {
        console.log(error);
    }
}

let getAllCourses = async (params) => {
    try {
        var postdata = {
            database: 'course',
            model: 'batch_details',
            docType: 1,
            query: [
                { $match: {"batchid": params.batchid }},
                { $unwind: "$course_details" },
                // { $match: {"batchid": params.batchid }},
                { $group: { _id: '$course_details.id' } },
                {
                    $group: {
                        _id: '',
                        "courseIds": {
                            "$push":
                                "$_id"
                        }
                    }
                },
                { $project: { _id: 0, courseIds: 1 } }]
        };
        let responsedata = await invoke.makeHttpCall("post", "aggregateData", postdata);
        if (responsedata && responsedata.data && responsedata.data[0].courseIds) {
            var post_dataa = {
                database: 'course',
                model: 'courses',
                docType: 1,
                query: {course_id : {$in : responsedata.data[0].courseIds}}
            }
            let responseadata = await invoke.makeHttpCall("post", "readData", post_dataa);
            if (responseadata.data.length) {
                return { success: true, message: responseadata.data }
            } else {
                return { success: false }
            }
        } else {
            return { success: false }
        }
    }catch(error){
        console.log(error);
    }
}

let getallfreecourses = async (data) => { 
    try {
        var limit_record = 10;
        var skip_record = parseInt(data.pagenumber) * parseInt(limit_record);
        var post_dataa = {
            database: 'course',
            model: 'courses',
            docType: 1,
            query: [{$match: {course_type : data.course_type, is_published : true, is_active : true}}, {$sort : {_id : -1}},{ "$skip": skip_record }, { "$limit": limit_record }]
        }
        let responseadata = await invoke.makeHttpCall("post", "aggregateData", post_dataa);
        return responseadata.data;
    }
    catch (err) {
        console.log(err);
    }
}

let getallfreecoursescount = async (data) => { 
    try {
        var post_dataa = {
            database: 'course',
            model: 'courses',
            docType: 1,
            query: [{$match: {course_type : data.course_type, is_published : true, is_active : true}}]
        }
        let responseadata = await invoke.makeHttpCall("post", "aggregateData", post_dataa);
        return responseadata.data.length;
    }
    catch (err) {
        console.log(err);
    }
}

let getcoursesbytype = async (data) => { 
    try {
        var limit_record = 10;
        var skip_record = parseInt(data.pagenumber) * parseInt(limit_record);
        var post_dataa = {
            database: 'course',
            model: 'courses',
            docType: 1,
            query: [{$match: {course_type : data.course_type, is_published : true, is_active : true}}, {$sort : {_id : -1}},{ "$skip": skip_record }, { "$limit": limit_record }]
        }
        let responseadata = await invoke.makeHttpCall("post", "aggregateData", post_dataa);
        return responseadata.data;
    }
    catch (err) {
        console.log(err);
    }
}

let getcoursesbytypecount = async (data) => { 
    try {
        var post_dataa = {
            database: 'course',
            model: 'courses',
            docType: 1,
            query: [{$match: {course_type : data.course_type, is_published : true, is_active : true}}]
        }
        let responseadata = await invoke.makeHttpCall("post", "aggregateData", post_dataa);
        return responseadata.data.length;
    }
    catch (err) {
        console.log(err);
    }
}
let admin_course_search = async (data) => {
    try {
        var limit_record = 12;
        var orderby;
        if (data.sort == 1) {
            orderby = { _id: 1 };
        } else {
            orderby = { _id: -1 };
        }
        var skip_record = parseInt(data.pagenumber) * parseInt(limit_record);
        var query;
        ///////course_id based search is implemented
        let queryData1 = { $and : [{ is_published: true, is_active: true}],
                 $or : [{'course_name': { $regex: data.search_string, $options: 'i' }},
                { 'course_id': { $regex: data.search_string, $options: 'i'  }} ]}
        let queryData2 = { $and : [{ is_published: { $ne: true} }],
                $or : [{'course_name': { $regex: data.search_string, $options: 'i' }},
               { 'course_id': { $regex: data.search_string, $options: 'i'  }} ]}
        let queryData3 = { $and : [{admin_id: data.userid,is_published: true, is_active: true}],
               $or : [{'course_name': { $regex: data.search_string, $options: 'i' }},
              { 'course_id': { $regex: data.search_string, $options: 'i'  }} ]}
        let queryData4 = { $and : [{admin_id: data.userid, is_published: { $ne: true}}],
              $or : [{'course_name': { $regex: data.search_string, $options: 'i' }},
             { 'course_id': { $regex: data.search_string, $options: 'i'  }} ]}
        let queryData5 = { $and : [{admin_id: data.userid}],
            $or : [{'course_name': { $regex: data.search_string, $options: 'i' }},
            { 'course_id': { $regex: data.search_string, $options: 'i'  }} ]}
        let queryData6 = { $or : [{'course_name': { $regex: data.search_string, $options: 'i' }},
            { 'course_id': { $regex: data.search_string, $options: 'i'  }} ]}
        ////////////////
        if (data.searh_type == "publish" && data.userid == "undefined") {
            query = [{ $match: queryData1 }, { $sort: orderby }, { "$skip": skip_record }, { "$limit": limit_record }]
        } else if (data.searh_type == "create" && data.userid == "undefined") {
            query = [{ $match: queryData2 }, { $sort: orderby }, { "$skip": skip_record }, { "$limit": limit_record }]
        } else if (data.searh_type == "draft" && data.userid == "undefined") {
            query = [{ $match: queryData2 }, { $sort: orderby }, { "$skip": skip_record }, { "$limit": limit_record }]
        } else if (data.searh_type == "publish" && data.userid != "undefined") {
            query = [{ $match: queryData3}, { $sort: orderby }, { "$skip": skip_record }, { "$limit": limit_record }]
        } else if (data.searh_type == "create" && data.userid != "undefined") {
            query = [{ $match: queryData4 }, { $sort: orderby }, { "$skip": skip_record }, { "$limit": limit_record }]
        } else if (data.searh_type == "draft" && data.userid != "undefined") {
            query = [{ $match: queryData4 }, { $sort: orderby }, { "$skip": skip_record }, { "$limit": limit_record }]
        } else if (data.searh_type == "undefined" && data.userid != "undefined") {
            query = [{ $match: queryData5 }, { $sort: orderby }, { "$skip": skip_record }, { "$limit": limit_record }]
        } else if (data.searh_type == "undefined" && data.userid == "undefined") {
            query = [{ $match: queryData6}, { $sort: orderby }, { "$skip": skip_record }, { "$limit": limit_record }]
        }
        var post_dataa = {
            database: 'course',
            model: 'courses',
            docType: 1,
            query: query
        }
        let responseadata = await invoke.makeHttpCall("post", "aggregateData", post_dataa);
        if (responseadata.data.length > 0) {
            for (const iterator1 of responseadata.data) {
                if (iterator1.admin_id == data.userid && iterator1.is_active == false) {
                    iterator1.search_is_created_by_me = true
                }
            }
            return responseadata.data;
        }
        else {
            return [];
        }
    }
    catch (err) {
        console.log(err);
        return { success: false, message: err }
    }
}
let admin_course_search_count = async (data) => { 
    try {
        var query;
        ///////course_id based search is implemented
        var orderby;
        if (data.sort == 1) {
            orderby = { _id: 1 };
        } else {
            orderby = { _id: -1 };
        }
        let queryData1 = { $and : [{ is_published: true, is_active: true}],
                 $or : [{'course_name': { $regex: data.search_string, $options: 'i' }},
                { 'course_id': { $regex: data.search_string, $options: 'i'  }} ]}
        let queryData2 = { $and : [{is_published: { $ne: true}}],
                $or : [{'course_name': { $regex: data.search_string, $options: 'i' }},
               { 'course_id': { $regex: data.search_string, $options: 'i'  }} ]}
        let queryData3 = { $and : [{admin_id: data.userid,is_published: true, is_active: true}],
               $or : [{'course_name': { $regex: data.search_string, $options: 'i' }},
              { 'course_id': { $regex: data.search_string, $options: 'i'  }} ]}
        let queryData4 = { $and : [{admin_id: data.userid, is_published: { $ne: true}}],
              $or : [{'course_name': { $regex: data.search_string, $options: 'i' }},
             { 'course_id': { $regex: data.search_string, $options: 'i'  }} ]}
        let queryData5 = { $and : [{admin_id: data.userid}],
            $or : [{'course_name': { $regex: data.search_string, $options: 'i' }},
            { 'course_id': { $regex: data.search_string, $options: 'i'  }} ]}
        let queryData6 = { $or : [{'course_name': { $regex: data.search_string, $options: 'i' }},
            { 'course_id': { $regex: data.search_string, $options: 'i'  }} ]}
        ///////////////////////////
        if (data.searh_type == "publish" && data.userid == "undefined") {
            query = [{ $match: queryData1 }]
        } else if (data.searh_type == "create" && data.userid == "undefined") {
            query = [{ $match: queryData2 }]
        } else if (data.searh_type == "draft" && data.userid == "undefined") {
            query = [{ $match: queryData2 }]
        } else if (data.searh_type == "publish" && data.userid != "undefined") {
            query = [{ $match: queryData3}]
        } else if (data.searh_type == "create" && data.userid != "undefined") {
            query = [{ $match: queryData4}]
        } else if (data.searh_type == "draft" && data.userid != "undefined") {
            query = [{ $match: queryData4}]
        } else if (data.searh_type == "undefined" && data.userid != "undefined") {
            query = [{ $match: queryData5}, { $sort: orderby }]
        } else if (data.searh_type == "undefined" && data.userid == "undefined") {
            query = [{ $match: queryData6}]
        }
        var post_dataa = {
            database: 'course',
            model: 'courses',
            docType: 1,
            query: query
        }
        let responseadata = await invoke.makeHttpCall("post", "aggregateData", post_dataa);
        return responseadata.data.length
    }
    catch (err) {
        console.log(err);
    }
};

let searchcoursesbycategory = async (data) => {
    try {
        var query2;
        if (data.input_type == "catalogue") {
            if (data.course_type.length > 0 && data.search_string != "undefined"){
                query2 = [{$match : {catalogue_id : data.input_id, 'course_name': { $regex: data.search_string, $options: 'i' }, course_type: {$in : data.course_type}, is_published: true, is_active: true}}]
            }
            else if(data.course_type.length > 0){
                query2 = [{$match : {catalogue_id : data.input_id, course_type: {$in : data.course_type}, is_published: true, is_active: true}}]
            }
            else if(data.search_string != "undefined"){
                query2 = [{$match : {catalogue_id : data.input_id, 'course_name': { $regex: data.search_string, $options: 'i' }, is_published: true, is_active: true}}]
            }
            else{
                return [];
            }
        }
        else if (data.input_type == "category") {
            if (data.course_type.length > 0 && data.search_string != "undefined"){
                query2 = [{$match : {category_id : data.input_id, 'course_name': { $regex: data.search_string, $options: 'i' }, course_type: {$in : data.course_type}, is_published: true, is_active: true}}]
            }
            else if(data.course_type.length > 0){
                query2 = [{$match : {category_id : data.input_id, course_type: {$in : data.course_type}, is_published: true, is_active: true}}]
            }
            else if(data.search_string != "undefined"){
                query2 = [{$match : {category_id : data.input_id, 'course_name': { $regex: data.search_string, $options: 'i' }, is_published: true, is_active: true}}]
            }
            else{
                return [];
            }
        }
        else if (data.input_type == "subcategory") {
            if (data.course_type.length > 0 && data.search_string != "undefined"){
                query2 = [{$match : {parent_sub_category_id : data.input_id, 'course_name': { $regex: data.search_string, $options: 'i' }, course_type: {$in : data.course_type}, is_published: true, is_active: true}}]
            }
            else if(data.course_type.length > 0){
                query2 = [{$match : {parent_sub_category_id : data.input_id, course_type: {$in : data.course_type}, is_published: true, is_active: true}}]
            }
            else if(data.search_string != "undefined"){
                query2 = [{$match : {parent_sub_category_id : data.input_id, 'course_name': { $regex: data.search_string, $options: 'i' }, is_published: true, is_active: true}}]
            }
            else{
                return [];
            }
        }
        else if (data.input_type == "supersubcategory") {
            if (data.course_type.length > 0 && data.search_string != "undefined"){
                query2 = [{$match : {super_sub_category_id : data.input_id, 'course_name': { $regex: data.search_string, $options: 'i' }, course_type: {$in : data.course_type}, is_published: true, is_active: true}}]
            }
            else if(data.course_type.length > 0){
                query2 = [{$match : {super_sub_category_id : data.input_id, course_type: {$in : data.course_type}, is_published: true, is_active: true}}]
            }
            else if(data.search_string != "undefined"){
                query2 = [{$match : {super_sub_category_id : data.input_id, 'course_name': { $regex: data.search_string, $options: 'i' }, is_published: true, is_active: true}}]
            }
            else{
                return [];
            }
        }
        var post_dataa = {
            database: 'course',
            model: 'courses',
            docType: 1,
            query: query2
        }
        let responseadata = await invoke.makeHttpCall("post", "aggregateData", post_dataa);
        return responseadata.data
    }
    catch (err) {
        console.log(err);
    }
};

let getFilterData = async (data) => {
    try {
        var limit_record = 10;
        var skip_record = parseInt(data.pagenumber) * parseInt(limit_record);
        var queryVal;
        var course_type_length = data.course_type.length
        var course_language_length = data.course_language.length
            if(data.catalogue_id) {
                queryVal = [{$match : { is_published: true, is_active: true, catalogue_id: { $regex: data.catalogue_id, $options: 'i' }}}]
            }
            if(data.category_id) {
                queryVal = [{$match : { is_published: true, is_active: true, category_id: { $regex: data.category_id, $options: 'i' }}}]
            }
            if(data.sub_category_id) {
                queryVal = [{$match : { is_published: true, is_active: true, parent_sub_category_id: { $regex: data.sub_category_id, $options: 'i' }}}]
            }
            if(data.super_sub_category_id) {
                queryVal = [{$match : { is_published: true, is_active: true, super_sub_category_id: { $regex: data.super_sub_category_id, $options: 'i' }}}]
            }
            if (course_type_length > 0) {
                queryVal = [{$match : { is_published: true, is_active: true, course_type: {$in : data.course_type} }}]
            }
            if (data.search_string != "undefined") {
                queryVal = [{$match : { is_published: true, is_active: true, 'course_name': { $regex: data.search_string, $options: 'i' } }}]
            }
            if (course_language_length > 0) {
                queryVal = [{$match : { is_published: true, is_active: true, course_language: {$in : data.course_language} }}]
            }
            if (data.publishedFromDate) {
                queryVal = [{$match : { is_published: true, is_active: true, created_at: {$gt : data.publishedFromDate}}}]
            }
            if (data.publishedToDate) {
                queryVal = [{$match : { is_published: true, is_active: true, created_at: {$gt : data.publishedToDate}}}]
            }
            if (data.pagenumber != "undefined") {
                queryVal = [{$match : { is_published: true, is_active: true}}, {$sort : {_id : -1}},{ "$skip": skip_record }, { "$limit": limit_record }]
            }
            else {
                queryVal = [{$match : { is_published: true, is_active: true}}, {$sort : {_id : -1}}]
            }
            var post_dataa = {
                database: 'course',
                model: 'courses',
                docType: 1,
                query: queryVal
            }
            let responseadata = await invoke.makeHttpCall("post", "aggregateData", post_dataa);
            return responseadata.data
    }
    catch (err) {
        console.log(err);
    }
};

let viewCourseForLearner = async (params) => {
    try {
        var course_data = {
            database: 'course',
            model: 'courses',
            docType: 1,
            query: [{$match:{"course_id" : params.course_id}},
            {$project:{
                course_name:1,
                course_mode:1,
                course_language:1,
                created_by:1,
                course_long_description:1,
                author_details:1,
                course_id:1
                }}]
        };
        let course_response = await invoke.makeHttpCall("post", "aggregateData", course_data);
        if (course_response.data.length != 0 ) {
            return { success: true, message: course_response.data[0] };
        } else {
            return { success: false, message: "Course data not found!" };
        }
    }
    catch (err) {
        // console.log(err);
        return { success: false, message: err };
    }
}


let getCourseForSequence = async (params) => {
    try {
        var check_course_count = {
            database: 'course',
            model: 'courses',
            docType: 1,
            query: [{ $match: { category_id: params.categoryId, is_published: true, is_active: true } },
            { $addFields: { "category_id": { $arrayElemAt: ["$category_id", -1] } } },
            { $addFields: { "parent_sub_category_id": { $arrayElemAt: ["$parent_sub_category_id", -1] } } },
            { $addFields: { "super_sub_category_id": { $arrayElemAt: ["$super_sub_category_id", -1] } } },
            {
                "$lookup": {
                    "from": "course_category",
                    "localField": "category_id",
                    "foreignField": "category_id",
                    "as": "categories"
                }
            },
            { "$match": { $or: [{ categories: { $exists: false } }, { categories: { $exists: true } }] } },
            { $addFields: { categoryName: "$categories.category_name" } },
            {
                "$lookup": {
                    "from": "course_sub_category",
                    "localField": "parent_sub_category_id",
                    "foreignField": "sub_category_id",
                    "as": "subCategories"
                }
            },
            { "$match": { $or: [{ subCategories: { $exists: false } }, { subCategories: { $exists: true } }] } },
            { $addFields: { subCategoryName: "$subCategories.sub_category_name" } },
            {
                "$lookup": {
                    "from": "course_super_sub_category",
                    "localField": "super_sub_category_id",
                    "foreignField": "super_sub_category_id",
                    "as": "superSubCategories"
                }
            },
            { "$match": { $or: [{ superSubCategories: { $exists: false } }, { superSubCategories: { $exists: true } }] } },
            { $addFields: { superSubCategoryName: "$superSubCategories.super_sub_category_name" } },
            {
                $project: {
                    "course_id": 1, "course_name": 1, "order": 1,
                    "categoryName": { $arrayElemAt: ["$categoryName", -1] },
                    "subCategoryName": { $arrayElemAt: ["$subCategoryName", -1] },
                    "superSubCategoryName": { $arrayElemAt: ["$superSubCategoryName", -1] }
                }
            }
            ]
        }
        let responseData = await invoke.makeHttpCall("post", "aggregateData", check_course_count);
        if (responseData && responseData.data && responseData.data.length) {
            var sort_array = _.orderBy(responseData.data, ['order'],['asc']);
            return sort_array;
        } else {
            return [];
        }
    } catch(error) {
        return error;
    }
}

let updateSequenceForCourse = async(params) => {
    try {
        for(const iterator of params.courses) {
            var updateData = {
                database: 'course',
                model: 'courses',
                docType: 1,
                query: {
                    "filter": { "course_id": iterator.course_id },
                    "update": {
                        order: iterator.order,
                    }
                }
            };
            await invoke.makeHttpCall("post", "insert", updateData);
        }
        return true;
    } catch(err){
        return error;
    }
}
// get-> Admin API - for JOB role Third level Category Sequence for Vocational
let getVocationalJobRoleSequence = async (params) => {
    try {
        var getCourse = {
            database: 'course',
            model: 'courses',
            docType: 1,
            query: [{ $match: { super_sub_category_id: {$in :[params.categoryId]}, is_published: true, is_active: true } },
            { $addFields: { "super_sub_category_id": { $arrayElemAt: ["$super_sub_category_id", -1] } } },
            {
                "$lookup": {
                    "from": "course_super_sub_category",
                    "localField": "super_sub_category_id",
                    "foreignField": "super_sub_category_id",
                    "as": "superSubCategories"
                }
            },
            { "$match": { $or: [{ superSubCategories: { $exists: false } }, { superSubCategories: { $exists: true } }] } },
            { $addFields: { superSubCategoryName: "$superSubCategories.super_sub_category_name" } },
            {
                $project: {
                    course_id: 1, course_name: 1, order: 1,super_sub_category_id:1,
                    "superSubCategoryName": { $arrayElemAt: ["$superSubCategoryName", -1] }
                }
            }
            ]
        }
        let responseDataCourse = await invoke.makeHttpCall("post", "aggregateData", getCourse);
        if (responseDataCourse && responseDataCourse.data && responseDataCourse.data.length) {
            var sortAarrayCourse = _.orderBy(responseDataCourse.data, ['order'], ['asc']);
            // return sortAarrayCourse;
            let jobRoleQuery = {
                database: 'course',
                model: 'course_super_sub_category',
                docType: 1,
                query: [
                    { $match: { super_sub_category_id: params.categoryId, is_active: true, sequence: { "$exists": true } } },
                    { $unwind: "$sequence" },
                    { $addFields: { "course_id": "$sequence.course_id" } },
                    { $addFields: { "order": "$sequence.order" } },
                    {
                        $lookup: {
                            from: "courses",
                            localField: "course_id",
                            foreignField: "course_id",
                            as: "courseData"
                        }
                    },
                    { $unwind: "$courseData" },
                    { $addFields: { "course_name": "$courseData.course_name" } },
                    { $addFields: { superSubCategoryName: "$super_sub_category_name" } },
                    { $project: { superSubCategoryName: 1, super_sub_category_id: 1, course_name: 1, course_id: 1, order: 1 } },
                ]
            }
            let responseData = await invoke.makeHttpCall("post", "aggregateData", jobRoleQuery);
            if (responseData && responseData.data && responseData.data.length) {
                var sortAarray = _.orderBy(responseData.data, ['order'], ['asc']);
                // code logic for adding a new course to the category, not displaying in sequence popupss
                let newCourseArray = _.differenceBy(sortAarrayCourse, sortAarray, 'course_id');
                if (newCourseArray && newCourseArray.length>0){
                    let mergeArray = [...sortAarray,...newCourseArray]
                    return mergeArray;
                }else{
                    return sortAarray;
                }
            } else if (sortAarrayCourse && sortAarrayCourse.length>0){
                return sortAarrayCourse
            } else{
                return []
            }
        }else{
            return []
        }
       
    }catch(error){
        if (error && error.code == 'ECONNREFUSED') {
            return { success: false, message: "Service unavailable. Please try again later.", status: 502 }
        } else {
            return { success: false, message: error }
        }
    }
}

// Update-> Admin API - for JOB role Third level Category Sequence for Vocational
let updateVocationalJobRoleSequence = async (params) => {
    try {
        let jobRoleUpdateQuery = {
            database: 'course',
            model: 'course_super_sub_category',
            docType: 1,
            query:  {
                "filter": { super_sub_category_id: params.categoryId, is_active: true},
                "update": { sequence: params.courses }
            }
        }
        let responseData = await invoke.makeHttpCall("post", "insert", jobRoleUpdateQuery);
        if (responseData && responseData.data && responseData.status === 200) {
            return responseData.data;
        } else {
            return [];
        }
    }catch(error){
        if (error && error.code == 'ECONNREFUSED') {
            return { success: false, message: "Service unavailable. Please try again later.", status: 502 }
        } else {
            return { success: false, message: error }
        }
    }
}

let courseDetails = async (params) => {
    try {
        let postdata = {
            database: 'course',
            model: 'courses',
            docType: 1,
            query:
                [
                    { $match: { "course_id": { $in: params.courseIdArr } } },
                ]
        };
        let responsedata = await invoke.makeHttpCall("post", "aggregateData", postdata);
        if (responsedata && responsedata.data && responsedata.data.length != 0) {
            return { success: true, data: responsedata.data, message: "All Record" }
        } else {
            return { success: false, message: "Record does not exist." }
        }
    }
    catch (error) {
        if (error && error.code == 'ECONNREFUSED') {
            return { success: false, message: msg[0].MSG000, status: msg[0].status }
        }
        else {
            error = (error.message) ? error.message : error
            return { success: false, message: error }
        }
    }
}
        
let batchDetails = async (courseArray) => {
    try {
        let postdata = {
            database: 'course',
            model: 'batch_details',
            docType: 1,
            query:
                [
                    { $unwind: "$course_details" },
                    { $match: { "course_details.id": { $in: courseArray } } },
                    {
                        $project: {
                            _id: 0,
                            "course_details.id": 1,
                            "batchname": 1,
                            "course_details.name": 1,
                            "batchid": 1
                        }
                    }
                ]
        };
        let responsedata = await invoke.makeHttpCall("post", "aggregateData", postdata);
        if (responsedata && responsedata.data && responsedata.data.length != 0) {
            return { success: true, data: responsedata.data }

        } else {
            return { success: false, message: "Record does not exist." }
        }
    }
    catch (error) {
        if (error && error.code == 'ECONNREFUSED') {
            return { success: false, message: msg[0].MSG000, status: msg[0].status }
        }
        else {
            error = (error.message) ? error.message : error
            return { success: false, message: error }
        }
    }
}

    
let getmoduleDetailsData = async (unmatchedData) => {
    try {
        let postdata = {
            database: 'wca',
            model: 'module_details',
            docType: 1,
            query: [
                { $match: { "courseid": { $in: unmatchedData } } }
            ]
        };
        let responsedata = await invoke.makeHttpCall("post", "aggregateData", postdata);
        if (responsedata && responsedata.data && responsedata.data.length != 0) {
            return { success: true, data: responsedata.data }

        } else {
            return { success: false, message: "Record does not exist." }
        }
    }
    catch (error) {
        if (error && error.code == 'ECONNREFUSED') {
            return { success: false, message: msg[0].MSG000, status: msg[0].status }
        }
        else {
            error = (error.message) ? error.message : error
            return { success: false, message: error }
        }
    }
}

let getmoduleDetailsPathData = async (unmatchedData) => {
    try {
        let postdata = {
            database: 'wca',
            model: 'module_details_path',
            docType: 1,
            query: [
                { $match: { "course_id": { $in: unmatchedData } } }
            ]
        };
        let responsedata = await invoke.makeHttpCall("post", "aggregateData", postdata);
        if (responsedata && responsedata.data && responsedata.data.length != 0) {
            return { success: true, data: responsedata.data }

        } else {
            return { success: false, message: "Record does not exist." }
        }
    }
    catch (error) {
        if (error && error.code == 'ECONNREFUSED') {
            return { success: false, message: msg[0].MSG000, status: msg[0].status }
        }
        else {
            error = (error.message) ? error.message : error
            return { success: false, message: error }
        }
    }
}

let insertTrashCourse = async (insertArr) => {
    try {
        let postdata = {
            database: 'course',
            model: 'lxpTrashCourse',
            docType: 0,
            query: insertArr

        };
        let responsedata = await invoke.makeHttpCall("post", "insert", postdata);
        if (responsedata && responsedata.data && responsedata.data.length != 0) {
            return { success: true, data: responsedata.data, message: "Inserted successfully" }
        } else {
            return { success: false, message: "Insertion Failed", data: responsedata.data }
        }
    }
    catch (error) {
        if (error && error.code == 'ECONNREFUSED') {
            return { success: false, message: msg[0].MSG000, status: msg[0].status }
        }
        else {
            error = (error.message) ? error.message : error
            return { success: false, message: error }
        }
    }
}

let deletecourse = async (unmatchedData) => {
    try {
        var postdata = {
            database: 'course',
            model: 'courses',
            docType: 0,
            query:
                { "course_id": { $in: unmatchedData } },

        };
        let responsedata = await invoke.makeHttpCall("post", "deleteMany", postdata);
        if (responsedata && responsedata.data && responsedata.data.deletedCount > 0) {
            return { success: true, message: "deleted successfully", data: responsedata.data }
        }else{
            return { success: false, message: "No Course to delete", data: responsedata.data }
        }

    } catch (error) {
        if (error && error.code == 'ECONNREFUSED') {
            return { success: false, message: msg[0].MSG000, status: msg[0].status }
        }
        else {
            error = (error.message) ? error.message : error
            return { success: false, message: error }
        }
    }
}

let deleteCourseModule = async (unmatchedData) => {
    try {
        var postdata = {
            database: 'wca',
            model: 'module_details',
            docType: 0,
            query:
                { "courseid": { $in: unmatchedData } },

        };
        let responsedata = await invoke.makeHttpCall("post", "deleteMany", postdata);
        if (responsedata && responsedata.data && responsedata.data.deletedCount > 0) {
            return { success: true, message: "deleted successfully", data: responsedata.data }
        }else{
            return { success: false, message: "No Course to delete", data: responsedata.data }
        }
    } catch (error) {
        if (error && error.code == 'ECONNREFUSED') {
            return { success: false, message: msg[0].MSG000, status: msg[0].status }
        }
        else {
            error = (error.message) ? error.message : error
            return { success: false, message: error }
        }
    }
}


let deleteCourseModulePath = async (unmatchedData) => {
    try {
        var postdata = {
            database: 'wca',
            model: 'module_details_path',
            docType: 0,
            query:
                { "course_id": { $in: unmatchedData } },

        };
        let responsedata = await invoke.makeHttpCall("post", "deleteMany", postdata);
        if (responsedata && responsedata.data && responsedata.data.deletedCount > 0) {
            return { success: true, message: "deleted successfully", data: responsedata.data }
        }else{
            return { success: false, message: "No Course to delete", data: responsedata.data }
        }
    } catch (error) {
        if (error && error.code == 'ECONNREFUSED') {
            return { success: false, message: msg[0].MSG000, status: msg[0].status }
        }
        else {
            error = (error.message) ? error.message : error
            return { success: false, message: error }
        }
    }
}


let getSkillsNameList = async () => {
    try {
        var postdata = {
            database: 'user',
            model: 'skills',
            docType: 1,
            query: [
                { $sort: { name: 1 } },
                {$project:{
                    _id:0,
                    id:1,
                    name:1
                }},
            ]
        };
        let responseData = await invoke.makeHttpCall("post","aggregateData",postdata);
        return responseData.data;
    }
    catch (error) {
        error= (error.message) ? error.message : error
        return {success: false, message:error};
    }
};



let deleteActivityFunc = async (data) => {

    try {
        var learnerIds = [];
        var postdata = {
            database: 'course',
            model: 'activity_details',
            docType: 1,
            query: [
                {
                    $match: {
                        batchid: data.batchid,
                        courseid: data.courseid,

                    }
                },
                {
                    $addFields: {
                        module1: {
                            $filter: {
                                input: '$moduledetails',
                                as: 'modules',
                                cond: {
                                    $eq: ['$$modules.modulename', data.modulename]
                                }
                            }
                        }
                    }
                },
                {
                    $unwind: {
                        path: '$module1',
                        preserveNullAndEmptyArrays: true
                    }
                },
                {
                    $addFields: {
                        module2: {
                            $filter: {
                                input: '$module1.topicdetails',
                                as: 'topicdetails',
                                cond: {
                                    $and: [
                                        {
                                            $eq: [
                                                '$$topicdetails.activityid',
                                                data.activityid
                                            ]
                                        },

                                    ]
                                }
                            }
                        }
                    }
                },
                {
                    $unwind: {
                        path: '$module2',
                        preserveNullAndEmptyArrays: true
                    }
                },
                {
                    $group: {
                        _id: '$module2.learners.id',
                        courseDetails: {
                            $first: {
                                activityid: '$module2.activityid',
                                batchid: '$batchid',
                                courseid: '$module2.courseid',
                                activityname: '$module2.activityname',
                                activitytype: '$module2.activitytype',
                                modulename: '$module1.modulename',
                                topicname: '$module2.topicname',
                                link: '$module2.link',
                                href: '$module2.href',
                                parent: '$module2.parent',
                                id: '$module2.id',
                                copy: "$module2.copy"

                            }
                        }
                    }
                },
                {
                    $project: {
                        learnerIds: "$_id",
                        activityid: "$courseDetails.activityid",
                        batchid: "$courseDetails.batchid",
                        courseid: "$courseDetails.courseid",
                        activityname: "$courseDetails.activityname",
                        activitytype: "$courseDetails.activitytype",
                        modulename: "$courseDetails.modulename",
                        topicname: "$courseDetails.topicname",
                        link: "$courseDetails.link",
                        href: "$courseDetails.href",
                        parentid: "$courseDetails.parent",
                        id: "$courseDetails.id",
                        copy: "$courseDetails.copy",
                        _id: 0

                    }
                }

            ]

        };
        //Soft Deletion 
        var activtyJson = {
            database: 'course',
            model: 'activity_details',
            docType: 1,
            query: {
                batchid: data.batchid,
                courseid: data.courseid
            }
        }
        let findActivityDetails = await invoke.makeHttpCall("post", "readData", activtyJson);
        var insertedData = []
        if (findActivityDetails.data && findActivityDetails.data.length > 0) {
            insertedData.push({
                "collectionType": "activity_details",
                "rowJsonObject": findActivityDetails.data[0]
            })
        }
        var assignmentTypeQuery = {}
        if (data.activityType == 'Project') {
            assignmentTypeQuery = { "projectActivity.course_id": data.courseid, "projectActivity.batchid": data.batchid, "projectActivity.module_id": data.modulename, "projectActivity.activityId": data.activityid }
        }
        if (data.activityType == 'Assignment') {
            assignmentTypeQuery = { "files.course_id": data.courseid, "files.batchid": data.batchid, "files.module_id": data.modulename, "files.activityId": data.activityid }
        }
        var userUploadJson = {
            database: 'user',
            model: 'user_uploaded_doc',
            docType: 1,
            query: assignmentTypeQuery
        }
        let finduserUploadDocDetails = await invoke.makeHttpCall("post", "readData", userUploadJson);
        if (finduserUploadDocDetails.data && finduserUploadDocDetails.data.length > 0) {
            insertedData.push({
                "collectionType": "user_uploaded_doc",
                "rowJsonObject": finduserUploadDocDetails.data[0]
            })
        }
        if (insertedData.length > 0) {
            let postdata = {
                database: 'course',
                model: 'lxpTrashCourse',
                docType: 0,
                query: insertedData

            };
            await invoke.makeHttpCall("post", "insertMany", postdata);
        }
        let learnerIdsRes = await invoke.makeHttpCall("post", "aggregateData", postdata);
        let updateQuery;
        if (learnerIdsRes.data[0].copy == "false") {
            updateQuery = {
                "$set": {
                    "moduledetails.$[m].topicdetails.$[t]": {
                        "topicname": learnerIdsRes.data[0].topicname,
                        "link": learnerIdsRes.data[0].link,
                        "href": learnerIdsRes.data[0].href,
                        "topic_status": "true",
                        "ebox_attempt_id": "",
                        "ebox_attempt_title": "",
                        "id": learnerIdsRes.data[0].id,
                        "parent": learnerIdsRes.data[0].parentid,
                        "status": false,
                        "activityid": "",
                        "resourcefile": [],
                        "learners": [],
                        "trainers": [],
                        "evaluationmode": [],
                        "generated": false
                    }
                }
            }
        }
        else {
            updateQuery = {
                "$pull": {
                    "moduledetails.$[m].topicdetails": { activityid: learnerIdsRes.data[0].activityid }
                }
            }
        }

        if (learnerIdsRes.data && learnerIdsRes.data.length && learnerIdsRes.data[0].learnerIds && learnerIdsRes.data[0].learnerIds.length) {
            var learnerIds = learnerIdsRes.data[0].learnerIds;


            var postdata2 = {
                database: 'course',
                model: 'activity_details',
                docType: 3,
                query: {
                    "filter": {
                        "batchid": learnerIdsRes.data[0].batchid,
                        "courseid": learnerIdsRes.data[0].courseid
                    },
                    "update": updateQuery
                },
                options: { arrayFilters: [{ "m.modulename": learnerIdsRes.data[0].modulename }, { "t.topicname": learnerIdsRes.data[0].topicname, "t.activityid": learnerIdsRes.data[0].activityid }] }
            };
            let pushRes = await invoke.makeHttpCall("post", "insert", postdata2);

            if (pushRes.data.nModified !== 0) {
                var activityBasedFilter = {}, activityBasedpullObj = {}
                if (data.activityType == 'Project') {
                    activityBasedFilter = { "user_id": { $in: learnerIds } };
                    activityBasedpullObj = { "$pull": { "projectActivity": { "course_id": learnerIdsRes.data[0].courseid,
                    "activityId": learnerIdsRes.data[0].activityid,  "batchid": learnerIdsRes.data[0].batchid } } };

                }

                if (data.activityType == 'Assignment') {
                    activityBasedFilter = { "user_id": { $in: learnerIds } };
                    activityBasedpullObj = { "$pull": { "files": { "course_id": learnerIdsRes.data[0].courseid,
                    "activityId": learnerIdsRes.data[0].activityid , "batchid": learnerIdsRes.data[0].batchid } } };

                }

                var postdata3 = {
                    database: 'user',
                    model: 'user_uploaded_doc',
                    docType: 3,
                    query: {
                        "filter": activityBasedFilter,
                        "update": activityBasedpullObj
                    },

                };
                let pullResUserUploadDoc = await invoke.makeHttpCall("post", "insert", postdata3);
                if (pullResUserUploadDoc.data.nModified > 0) {
                    return { success: true, message: "Data Updated Successfully" }
                } else {
                    return { success: false, message: "No such data found" }
                }

            } else {
                return { success: false, message: "no changes done" }
            }
        } else {
            return { success: false, message: "No such data found" }
        }
    }
    catch (error) {
        error = (error.message) ? error.message : error
        return { success: false, message: error };
    }


};
let getcategoryadmin_old= async (data) => {
    try {
        var category_arr = [];
        var resp_arr = [];
        var limit_record = 20;
        var skip_record = parseInt(data.pagenumber) * parseInt(limit_record);
        let array;
        let isCategoryMappedForOrg = await getCategoryOrg_old(data);

        if(isCategoryMappedForOrg && isCategoryMappedForOrg.success && isCategoryMappedForOrg.categoryData
            && isCategoryMappedForOrg.categoryData.category && isCategoryMappedForOrg.categoryData.category.length) {
            if(data.searchString!='undefined'){ 
                array = [
                    {$match:{category_id:{$in:isCategoryMappedForOrg.categoryData.category}}},
                    { $match: { "is_active": true ,'category_name': { $regex:  data.searchString, $options: 'i'} }}, 
                { "$sort": { "_id": -1 } },
                 { "$skip": skip_record }, { "$limit": limit_record }]
            }else{
                array = [
                { $match: {$and : [{category_id:{$in:isCategoryMappedForOrg.categoryData.category}},{ "is_active": true }] }}, 
                { "$sort": { "_id": -1 } }, 
                { "$skip": skip_record }, { "$limit": limit_record }]
            }
        } else {
            if(data.searchString!='undefined'){
                array = [{ $match: { "is_active": true ,'category_name': { $regex:  data.searchString, $options: 'i'} }}, { "$sort": { "_id": -1 } },
                 { "$skip": skip_record }, { "$limit": limit_record }]
            }else{
                array = [{ $match: { "is_active": true } }, { "$sort": { "_id": -1 } }, 
                { "$skip": skip_record }, { "$limit": limit_record }]
            }
        }


        var post_data = {
            database: 'course',
            model: 'course_category',
            docType: 1,
            query: array
        };
        let dataa = await invoke.makeHttpCall("post", "aggregateData", post_data);
        if (dataa.data.length > 0) {
            for (const iterator of dataa.data) {
                category_arr.push(iterator.category_id)
            }
            var check_course_count = {
                database: 'course',
                model: 'category_course_count',
                docType: 1,
                query: [{$match:{ input_id: {$in : category_arr} } }]
            }
            let resp_data = await invoke.makeHttpCall("post", "aggregateData", check_course_count);
            var count_data = resp_data.data;
            for (const iteratora of dataa.data) {
                var check_count = _.find(count_data, { input_id: iteratora.category_id })
                if (check_count != undefined) {
                    iteratora.course_count = check_count.course_count
                }
                else {
                    iteratora.course_count = 0
                }   
            }
            var get_child_data = {
                database: 'course',
                model: 'course_sub_category',
                docType: 1,
                query: { is_active: true }
            };
            let res_data = await invoke.makeHttpCall("post", "readData", get_child_data);
            if (res_data.data.length > 0) {
                // Sonar qube fix --> check_child is defined but not used
                // var check_child = 
                await asyncLoop(dataa.data, async function (iterator, callback) {
                    var category_data = iterator;
                    var sub_category_data = res_data.data;
                    var check_parent = _.find(sub_category_data, { parent_category_id: [category_data.category_id] })
                    if (check_parent == undefined) {
                        category_data.is_child = false
                    }
                    else {
                        category_data.is_child = true
                    }
                    resp_arr.push(category_data);
                    callback();
                }, async function (err) {
                    if (err) {
                        return err;
                    } else {
                        return resp_arr
                    }
                })
                if (resp_arr.length > 0) {
                    return resp_arr
                }
                else {
                    return [];
                }
            }
        }
        else {
            return [];
        }
    }
    catch (err) {
        console.log(err);
    }
};
let getCategoryOrg_old = async (data) => {
    try {
        var post_data = {
            database: 'user',
            model: 'users_v2',
            docType: 1,
            query: [
                { $match: { "user_id": data.userId } },
                {
                    $lookup: {
                        from: "organization",
                        localField: "username",
                        foreignField: "admin_details.admin_username",
                        as: "orgdetail"
                    }
                },
                { $unwind: { path: "$orgdetail" } },
                {
                    $graphLookup: {
                        from: "organization",
                        startWith: "$username",
                        connectFromField: "admin_details.admin_username",
                        connectToField: "admin_details.admin_username",
                        depthField: "100",
                        as: "children",
                        // restrictSearchWithMatch: { "type" : "organization" }
                    }
                },
                { $unwind: { path: "$children" } }
            ]
        };
        let response = await invoke.makeHttpCall("post", "aggregateData", post_data);
        if(response && response.data && response.data.length && response.data[0].children && 
            response.data[0].orgdetail && response.data[0].orgdetail.group_details) {
            // response.data[0].children.category && response.data[0].children.category.length) {
            var superadmin = response.data[0].orgdetail.group_details.some((x) => x.group_type == 'superadmin');
            if(!superadmin) {
                return { success: true, categoryData : response.data[0].children}
            } else {
                return{ success :false };
            }
        } else {
            return{ success :false };
        }
    } catch (error) {
        return{ success :false };
    }
}
let getStackMappingCourse = async (params) => {
   try {
          let limit = 10
          let skip = params.pageNumber !== "all" ? parseInt(params.pageNumber) * limit : 0
          var postdata = {
              database:'course',
              model:'stackCourse',
              docType:1,
              query:
              [
                  {
                      '$match': { 'isActive': true }
                  },
                  {
                    '$lookup': {
                      'from': 'courses',
                      'localField': 'courseDetails.courseId',
                      'foreignField': 'course_id',
                      'as': 'courseDetailsData'
                    }
                  },
            {
                '$addFields': {
                  'courseDetails': {
                    '$map': {
                      'input': '$courseDetails',
                      'as': 'cd',
                      'in': {
                        '$mergeObjects': [
                          '$$cd', {
                            '$let': {
                              'vars': {
                                'matched': {
                                  '$arrayElemAt': [
                                    {
                                      '$filter': {
                                        'input': '$courseDetailsData',
                                        'as': 'cdd',
                                        'cond': {
                                          '$eq': [
                                            '$$cdd.course_id', '$$cd.courseId'
                                          ]
                                        }
                                      }
                                    }, 0
                                  ]
                                }
                              },
                              'in': {
                                'courseName': '$$matched.course_name',
                                'credits': '$$matched.courseMetaData.credits',
                                'courseImage': '$$matched.course_img_url',
                                'course_type': '$$matched.course_type'
                              }
                            }
                          }
                        ]
                      }
                    }
                  }
                }
              },
                  {
                    '$project': {
                      '_id': 1,
                      'stackName':  { "$ifNull": ["$stackName", ""] },
                      'stackId':  { "$ifNull": ["$stackId", ""] },
                      'department':  { "$ifNull": ["$department", ""] },
                      'courseDetails':  { "$ifNull": ["$courseDetails", ""] },
                      'createdOn':  { "$ifNull": ["$createdOn", ""] },
                      'updatedOn':  { "$ifNull": ["$updatedOn", ""] },
                      'isActive': { "$ifNull": ["$isActive", ""] },
                      'created_by': { "$ifNull": ["$created_by", ""] },
                      'updated_by': { "$ifNull": ["$updated_by", ""] }
                    }
                  }
                ]
          }
          if (params.stackSearch) {
              const searchCriteria = [];
              if (params.stackSearch.stackName) {
                  searchCriteria.push({ 'stackName': { $regex: params.stackSearch.stackName, $options: 'i' } });
              } else if (params.stackSearch.department){
                searchCriteria.push({ 'department': { $regex: params.stackSearch.department, $options: 'i' } });
              } else if (params.stackSearch.created_by) { 
                searchCriteria.push({ 'created_by': { $regex: params.stackSearch.created_by, $options: 'i' } });
              } else if(params.stackSearch.updated_by) {
                searchCriteria.push({ 'updated_by': { $regex: params.stackSearch.updated_by, $options: 'i' } });
              }
              if (searchCriteria.length) {
                  postdata.query.splice(1,0,{
                      $match: {
                          $and: searchCriteria
                      }
                  });
              }
          }
          if (params.pageNumber == "all") {
              postdata.query.push({
                  $facet: {
                      totalCount: [{ $count: "count" }],
                      documents: [{ "$sort": { _id: -1 } }]
                  }
              })
          } else {
              postdata.query.push({
                  $facet: {
                      'totalCount': [
                          {
                            '$count': 'count'
                          }
                        ],
                        'documents': [
                          { $sort: { _id: -1 } },
                          {
                            '$skip': skip
                          }, {
                            '$limit': limit
                          },
                        ]
                  }
              })
          }
          let responsedata = await invoke.makeHttpCall("post", "aggregateData", postdata);
          if(responsedata && responsedata.data && responsedata.data[0].documents.length){
              let totalCount = responsedata.data[0].totalCount[0]?.count || 0;
              let documents = responsedata.data[0].documents;
              return {
                  success: true,
                  message: "Fetch stack course list",
                  data: documents,
                  totalCount: totalCount,
              };
          } else {
              return { success: false, message: "No data found", data: [] }
          }
      } catch (error) {
          error = (error.message) ? error.message : error
          return { success: false, message: error }
      }
}
let saveStackMapping = async (params) => {
    var randomkey = Date.now();
    let courseids = params.courseDetails.map(course => course.CourseId);
    try {
        var postdata = {
            database:'course',
            model: 'courses',
            docType: 1,
            query: [{ '$match': { is_published: true, course_id: { $in: courseids } }}]
          };
          masterCourse = await invoke.makeHttpCall("post", "aggregateData", postdata);
          if(masterCourse && masterCourse.data && masterCourse.data.length > 0 && courseids.length == masterCourse.data.length) {
            if(params.requestType == 'InsertStack'){
                let insertionData = {
                    stackId: 'stack' + '_' + randomkey,
                    isActive: true,
                    stackName: params.stack.trim(),
                    courseDetails: params.courseDetails.map(course => ({ courseId: course.CourseId,semester:course.Semester })),
                    createdOn: new Date(),
                    updatedOn: new Date(),
                    created_by: params.created_by,
                    updated_by: params.updated_by,
                    department : params.department
                }
                var postdata = {
                    database:'course',
                    model: 'stackCourse',
                    docType: 0,
                    query: insertionData
                  };
                let queryResponse = await invoke.makeHttpCall("post", "insert", postdata);
                let   customStackCheck = await customStackMapping(params);
                return { success: true, message: "Stack created successfully" };
            } else {
                let editQueryRes = await editStackMappingCourse(params);
                let   customStackCheck = await customStackMapping(params);
                if(editQueryRes.success){
                    return {success: true, message: "Updated successfully"};
                } else {
                    return {success: false, message:editQueryRes.message};
                }
            }
          } else {
            return { success: false, message: "The entered course ID doesn't exist in our course database." }
            };

    } catch (error) {
        if (error && error.response && error.response.data && error.response.data.code === 11000){
            return ({ success: false, message: "Stack name already exists."})
        } else {
            error = (error.message) ? error.message : error
            return { success: false, error: error }
        }
    }
}
let customStackMapping = async (params) => {
    try {
        let readPostData = {
            database: 'course',
            model: 'stackCourse',
            docType: 0,
            query: { stackId: 'stack000' },
        };
        let customStackResponse = await invoke.makeHttpCall("post", "readData", readPostData);
        let existingCourses = [];
        if (customStackResponse?.data?.courseDetails.length > 0) {
            existingCourses = customStackResponse.data.courseDetails;
        }
        let existingCourseIds = existingCourses.map(course => course.courseId);
        let newCourses = params.courseDetails.filter(course => !existingCourseIds.includes(course.CourseId));
        if (newCourses.length === 0) {
            return { success: true, message: 'No new courses.' };
        }
        let updatedCourses = existingCourses.concat(newCourses.map(course => ({
            courseId: course.CourseId,
            semester: ""
        })));
        let updatePostData = {
            database: 'course',
            model: 'stackCourse',
            docType: 1,
            query: {
            "filter": { stackId: 'stack000' },
            "update": { $set: { "courseDetails": updatedCourses }, updatedOn: new Date() }
            }
        };
        await invoke.makeHttpCall("post", "insert", updatePostData);
        return { success: true, message: 'Custom stack updated with new courses' };
    } catch (error) {
        return { success: false, error: error.message || error };
    }
};

let editStackMappingCourse = async (params) => {
    try {
        var postdata = {
            database:'course',
            model: 'stackCourse',
            docType: 0,
            query: { stackId: params.stackId },
          };
      let queryResponse = await invoke.makeHttpCall("post", "readData", postdata);
      if(queryResponse && queryResponse.data){
        // if(queryResponse.data.stackName == params.stack){
        //     return ({ success: false, message: "Stack name already exists."})
        // } else {
            let updatePostData = {
                database: 'course',
                model: 'stackCourse',
                docType: 1,
                query: {
                "filter": { stackId: params.stackId },
                "update": { $set: {
                    stackName: params.stack.trim(),
                    courseDetails: params.courseDetails.map(course => ({ courseId: course.CourseId,semester:course.Semester })),
                    updatedOn: new Date(),
                    updated_by: params.updated_by,
                    department : params.department } }
                }
            };
            await invoke.makeHttpCall("post", "insert", updatePostData);
            return { success: true, message: 'Updated successfully' };
        // }
    } else {
        return { success: false, message: "No Stack Found", data: [] }
    }
    } catch (error) {
        if (error && error.response && error.response.data && error.response.data.code === 11000){
            return ({ success: false, message: "Stack name already exists."})
        } else {
            error = (error.message) ? error.message : error
            return { success: false, error: error }
        }
    }
}

let getStudentProgressionIFQM = async (params) => {
    try {
        var postdata = {
            database: 'user',
            model: 'users_v2',
            docType: 1,
            query: [
                {
                    '$match': {
                        'emailObject.email': params.emailId,
                        'is_active': true,
                        'is_admin': false,
                        'userOrigin': 'IFQM'
                    }
                }, {
                    '$lookup': {
                        'from': 'player_module_dtl',
                        'localField': 'user_id',
                        'foreignField': 'user_id',
                        'as': 'player_module_dtl'
                    }
                }, {
                    '$unwind': {
                        'path': '$player_module_dtl',
                        'preserveNullAndEmptyArrays': true
                    }
                }, {
                    '$lookup': {
                        'from': 'player_topic_dtl',
                        'let': {
                            'courseId': '$player_module_dtl.course_id',
                            'userId': '$player_module_dtl.user_id'
                        },
                        'pipeline': [
                            {
                                '$match': {
                                    '$expr': {
                                        '$and': [
                                            { '$eq': ['$course_id', '$$courseId'] },
                                            { '$eq': ['$user_id', '$$userId'] }
                                        ]
                                    }
                                }
                            }
                        ],
                        'as': 'player_topic_dtl'
                    }
                }, {
                    '$project': {
                        '_id': 0,
                        'courseId': '$player_module_dtl.course_id',
                        'courseName': '$player_module_dtl.course_name',
                        'TotalTopics': { '$size': '$player_topic_dtl' },
                        'TotalModules': { '$size': '$player_module_dtl.module' },
                        'progressionPercentage': '$player_module_dtl.course_percentage',
                        'status': {
                            '$cond': [
                                { '$eq': ['$player_module_dtl.status', 'completed'] },
                                'Completed',
                                {
                                    '$cond': [{ '$eq': ['$player_module_dtl.status', 'start'] }, 'Start', 'Ongoing']
                                }
                            ]
                        },
                        'courseStartDate': {
                            '$ifNull': [
                                {
                                    '$dateToString': {
                                        'format': '%Y-%m-%d',
                                        'date': '$player_module_dtl.startCourseTimeStamp'
                                    }
                                }, null
                            ]
                        },
                        'courseEndDate': {
                            '$ifNull': [
                                {
                                    '$dateToString': {
                                        'format': '%Y-%m-%d',
                                        'date': '$player_module_dtl.endCourseTimeStamp'
                                    }
                                }, null
                            ]
                        }
                    }
                },
                {
                    '$match': {
                        'status': {
                            '$regex': (params.searchString == "All"? "" :params.searchString),
                            '$options': 'i'
                        }
                    }
                }
            ]
        };
        let responsedata = await invoke.makeHttpCall("post", "aggregateData", postdata);
        if (responsedata && responsedata.data.length) {
            let courseids = responsedata?.data.map(item => item.courseId)
            let coursemetaData = {
                database: 'course',
                model: 'courses',
                docType: 1,
                query: [
                    {
                        '$match': {
                            'course_id': { $in: courseids }
                        }
                    }, {
                        '$project': {
                            '_id': 0,
                            'courseId': '$course_id',
                            'courseMetaData': {
                                'course_description': '$course_description'
                            }
                        }
                    }
                ]
            }
            let coursemetaDataResponse = await invoke.makeHttpCall("post", "aggregateData", coursemetaData);
            let Responsedata = coursemetaDataResponse?.data?.length ? coursemetaDataResponse?.data : []
            responsedata?.data.forEach(element => {
                let courseData = Responsedata?.find(item => item.courseId === element.courseId)
                if (courseData) {
                    element.courseMeta = {
                        ...courseData.courseMetaData,
                        totalTopics: element.TotalTopics,
                        topicModules: element.TotalModules
                    };
                    delete element.TotalTopics;
                    delete element.TotalModules;
                }
            })
            return { success: true, data: { totalCount: responsedata.data.length, records: responsedata.data, message: "Data Fetched Successfully" } }
        } else {
            return { success: false, data: { totalCount: 0, records: [], message: "No Data Found" } }
        }
    } catch (error) {
        return error
    }
}

module.exports = {
    viewcourse,
    usercourse,
    getallcategory,
    getsubcategory,
    getsupersubcategory,
    getsubcategorycourses,
    allcourses,
    track_course_dtl,
    coursescreatedbyme,
    coursespublishedbyme,
    publishcourse,
    draftcourse,
    coursescreatedbymecount,
    coursespublishedbymecount,
    draftcoursecount,
    default_category,
    getcategoryadmin,
    getCategoryList,
    getSubCategoryList,
    getSuperSubCategoryList,
    courseCreationInES,
    getsubcategorycoursescount,
    update_course_count,
    getAllCourses,
    getallfreecourses,
    getallfreecoursescount,
    getcoursesbytype,
    getcoursesbytypecount,
    admin_course_search,
    admin_course_search_count,
    courseUpdationInES,
    searchcoursesbycategory,
    getFilterData,
    viewCourseForLearner,
    getCourseForSequence,
    updateSequenceForCourse,
    getVocationalJobRoleSequence,
    updateVocationalJobRoleSequence,
    courseDetails,
    batchDetails,
    getmoduleDetailsData,
    getmoduleDetailsPathData,
    insertTrashCourse,
    deletecourse,
    deleteCourseModule,
    deleteCourseModulePath,
    getSkillsNameList,
    deleteActivityFunc,
    getcategoryadmin_old,
    getStackMappingCourse,
    saveStackMapping,
    editStackMappingCourse,
    getStudentProgressionIFQM
};