const invoke = require("../../lib/http/invoke");
var otpGenerator = require('otp-generator')
var pbkdf2 = require('pbkdf2-sha256')
const isValidBirthdate = require('is-valid-birthdate')
const _ = require("lodash");
var msg = require('../../messages/message.ts')
const sendSMS = require('./../../configuration/mailandsmsconfig/sms');
var moment = require("moment");
var axios = require('axios');
const axiosCookieJarSupport = require('axios-cookiejar-support').default;
const tough = require('tough-cookie');
axiosCookieJarSupport(axios);
var bcrypt = require('bcryptjs');
var role_service = require('../roles/roles.service');
var validator = require("email-validator");
const elsService=require('./els')
var logger = require("../../logger/logger");

let registration = async (params) => {
    try {
        var readdata = {
            database: 'user',
            model: 'users_v2',
            docType: 0,
            query: {
                "emailObject.email": params.email
            }
        };
        let response_data = await invoke.makeHttpCall("post", "readData", readdata);
        if (response_data.data == "") {
            var user_id = otpGenerator.generate(6, { upperCase: false, specialChars: false });
            var tmp_json  = {
                "user_id" : user_id,
                "full_name": params.full_name,
                "username": params.email,
                "onboard" : false,
                "emailObject":{
                    "email" : params.email,
                    "link" : "",
                    "email_verified" : false,
                    "term_condition" : true
                },
                "mobileObject" : {
                    "mobile_no" : params.mobile_number,
                    "isverfied" : false,
                    "otp" : 0,
                    "expire_at" : moment(new Date()).add(1, 'hours')
                },
                "group_mapping" : {
                    "admin" : params.organization_id,
                    "group_id" : params.group_id,
                    "group_name" : params.group_name
                },
                "isTesting" : params.isTesting,
                "is_admin" : false,
                "is_blocked" : false,
                "created_on" : moment(new Date()),
                "created_by" : params.organization_name?params.full_name:"Admin",
                "userSecretkey": Math.floor(100000000000000 + Math.random() * 900000000000000),
                "is_active" : true,
                "org_dtl" : {
                    "org_name" : params.organization_name,
                    "org_type" : params.org_type ? params.org_type : '',
                    "org_id" : params.organization_id
                }
            } 
            var postdata = {
                database: 'user',
                model: 'users_v2',
                docType: 0,
                query: tmp_json
            };
            let responsedata = await invoke.makeHttpCall("post", "insert", postdata);
            if (responsedata && responsedata.data) {
                return { success: true, message: responsedata.data }              
            } else {
                return false
            }
        }
        else {
            var get_user_data = {
                database: 'user',
                model: 'users_v2',
                docType: 0,
                query: {
                    user_id: response_data.data.user_id
                }
            };
            let user_data = await invoke.makeHttpCall("post", "readData", get_user_data);
            if (user_data.data.is_active == false) {
                return { success: false, message: 'Your email ID is deactivated, please contact admin' }
            }
            else if (user_data.data.is_blocked == true) {
                return { success: false, message: 'Your email ID is blocked, please contact admin' }
            }
            else {
                return { success: false, message: 'This email address is already registered' }
            }
        }

    } catch (error) {
        console.log('error block' + error);
        if (error && error.code == 'ECONNREFUSED') {
            return { success: false, message: msg[0].MSG000, status: msg[0].status }
        } else if (error && error.response && error.response.data && error.response.data.code == 11000) {
            return { success: false, message: 'This email address is already registered', data: error.response.data.keyValue }
        }
        else {
            return error
        }

    }
}

let getOtp=async(params)=>{
    try {
        params.expire_at = moment(new Date()).add(1,'minutes')
        var postdata = {
            database:'user',
            model: 'mobile_register',
            docType: 0,
            query: params
          };
        
          let responsedata = await invoke.makeHttpCall("post", "insert", postdata);
          if(responsedata && responsedata.data){
            return {success:true,message: responsedata.data}
          }else{
            return false
          }
          
    } catch (error) {
        if(error && error.code=='ECONNREFUSED'){
            return {success:false,message:msg[0].MSG000,status:msg[0].status}
        }else if(error && error.response && error.response.data &&  error.response.data.code==11000){
            return {success:true,message:'Mobile number is already registered'}
        }
        else{
            return error
        }
    }
}
let updateOtp=async(otp,mob)=>{
    try {
        var postdata = {
            database:'user',
            model: 'users_v2',
            docType: 1,
            query: {
                "filter" : { "mobileObject.mobile_no": mob },
                "update" : { "mobileObject.otp": otp, "mobileObject.expire_at":moment(new Date()).add(1,'minutes') }
            }
          };
        
          let responsedata = await invoke.makeHttpCall("post", "insert", postdata);
          if(responsedata && responsedata.data){
            sendSMS("LxpEdu", "Your requested otp is - " + otp, mob);
            return {success:true,message: responsedata.data}
          }else{
            return false
          }
          
    } catch (error) {
       return error
    }
}

let findRecord=async(params)=>{
    try {
        var postdata = {
            database:'user',
            model: 'users_v2',
            docType: 1,
            query: {
                "emailObject.email":params.email
            }
          };
        
          let responsedata = await invoke.makeHttpCall("post", "readData", postdata);
          if(responsedata && responsedata.data && responsedata.data.length!=0){
            return {success:true,message: responsedata.data}
          }else if(responsedata && responsedata.data && responsedata.data.length==0){
            return {success:false,message: 'email is not registerd.'}
          }else{
            return false
          }
    } catch (error) {
        if(error && error.code=='ECONNREFUSED'){
            return {success:false,message:msg[0].MSG000,status:msg[0].status}
        }else if(error && error.response && error.response.data){
            return {success:false,message:error.response.data,error:'Duplicate email'}
        }
        else{
            return error
        }
    }
}
let registeruser=async(params)=>{
    try {
        var key = params.password
        var salt = 'salt'
        var res = pbkdf2(key, salt, 1, 64);      
        params.password=res.toString('hex')
        params.reset_password=res.toString('hex')
        let updateParams;
        var next_reset = moment(new Date()).add(60,'days');
        if (params.nodebb_response && params.nodebb_response!=undefined){            
            updateParams = { "password": params.password,"reset_password":params.password,
            "is_password_updated":true, nodebb_response : params.nodebb_response,"onboard" : true,
            "password_history.reset_date": new Date(),
            "password_history.next_reset_date":next_reset,
            "password_history.password_array":[params.password]};
        }else{
            updateParams = { "password": params.password,"reset_password":params.password,
            "is_password_updated":true,"onboard" : true,
            "password_history.reset_date": new Date(),
            "password_history.next_reset_date":next_reset,
            "password_history.password_array":[params.password]};
        }

        var postdata = {
            database:'user',
            model: 'users_v2',
            docType: 1,
            query: {
            "filter": { "user_id": params.user_id},
            "update": updateParams
            }
          };
          let responsedata = await invoke.makeHttpCall("post", "insert", postdata);
          if(responsedata && responsedata.data){
            return {success:true,message: responsedata.data}
          }else{
            return false
          }
    } catch (error) {
        if(error && error.code=='ECONNREFUSED'){
            return {success:false,message:msg[0].MSG000,status:msg[0].status}
        }else if(error && error.response && error.response.data && error.response.data.code==11000 ){
            return {success:false,message:'Username already exists'}
        }
        else{
            return error
        }
    }
}

/* for updating the flag value */
let linkexpired=async(modelName,params)=>{
    try {
        var postdata = {
            database:'user',
            model: modelName,
            docType: 1,
            query: params
          };
          let responsedata = await invoke.makeHttpCall("post", "insert", postdata);
          if(responsedata && responsedata.data){
            return {success:true,message: responsedata.data}
          }else{
            return false
          }
    } catch (error) {
        if(error && error.code=='ECONNREFUSED'){
            return {success:false,message:msg[0].MSG000,status:msg[0].status}
        } else{
            return error
        }
    }
}

/* for soft deletion of the qualification */
let deleteuserqualification=async(params)=>{
    try {
        var postdata = {
            database:'user',
            model: 'user_profile',
            docType: 1,
            query: {
                "filter": { "user_id": params.user_id, "qualification._id": params.qualification },
                "update": { "qualification.$.is_active":false}
            }
          };
          let responsedata = await invoke.makeHttpCall("post", "insert", postdata);
          if(responsedata && responsedata.data){
            return {success:true,message: responsedata.data}
          }else{
            return false
          }
    } catch (error) {
        if(error && error.code=='ECONNREFUSED'){
            return {success:false,message:msg[0].MSG000,status:msg[0].status}
        }
        else{
            return error
        }
    }
}

let updateprofile=async(params)=>{
    try {
        var postdata = {
            database:'user',
            "docType":1,
            
            "model":"users_v2",
            "query":[
                { "$match": { "user_id": params.user_id } }
            ]
            }
        
          let responsedata = await invoke.makeHttpCall("post", "aggregateData", postdata);
          if(responsedata && responsedata.data && responsedata.data.length!=0){
            return {success:true,message: responsedata.data}
          }else if(responsedata && responsedata.data && responsedata.data.length==0){
            return {success:false,message:'User does not exist'}
          }
          else{
            return false
          }
    } catch (error) {
        if(error && error.code=='ECONNREFUSED'){
            return {success:false,message:msg[0].MSG000,status:msg[0].status}
        }else if(error && error.response && error.response.data && error.response.data.code==11000 ){
            return {success:false,message:'Duplicate username'}
        }
        else{
            return error
        }
    }
}
let suggestion=async(params)=>{
    try {
        var postdata = {
            database:'user',
            model: 'users_v2',
            docType: 1,
            query: [
                { "$match": { "user_id": params.user_id } },
                { $project:{ 
                    email: "$emailObject.email",
                    full_name: 1,
                    user_id: 1,
                    email: "$emailObject.term_condition",
                    email_verify: "$emailObject.email_verified",
                    created_on: 1,
                    title_id: 1,
                    is_active: 1
                }}
            ]
          };
        
          let responsedata = await invoke.makeHttpCall("post", "aggregateData", postdata);
          if(responsedata && responsedata.data){
            return {success:true,message: responsedata.data}
          }else{
            return false
          }
    } catch (error) {
        if(error && error.code=='ECONNREFUSED'){
            return {success:false,message:msg[0].MSG000,status:msg[0].status}
        }
        else{
            return error
        }
    }
}
let findRecordEmail=async(params)=>{
    try {
        var postdata = {
            database:'user',
            model: 'users_v2',
            docType: 1,
            query: [
                { "$match": { "is_active": true, "emailObject.email": params } },
                {$lookup: {
                    from: "user_role_mapping",
                    localField: "user_id",
                    foreignField: "user_id",
                    as: "role"
                 }},
                { $project:{ 
                    email: "$emailObject.email",
                    full_name: 1,
                    user_id: 1,
                    term_condition: "$emailObject.term_condition",
                    email_verify: "$emailObject.email_verified",
                    created_on: 1,
                    title_id: 1,
                    username:1,
                    is_admin:1,
                    userSecretkey:1,
                    is_active: 1,
                    role:1
                }}
            ]
          };
        
          let getUserRecord = await invoke.makeHttpCall("post", "aggregateData", postdata);
          if(getUserRecord && getUserRecord.data){
              if(getUserRecord.data[0].role.length !=0 && getUserRecord.data[0].user_id =="g93jln"){
                return false   
              }else{
                return {success:true,message: getUserRecord.data} 
              }            
          }else{
            return false
          }
    } catch (error) {
        if(error && error.code=='ECONNREFUSED'){
            return {success:false,message:msg[0].MSG000,status:msg[0].status}
        }
        else{
            return error
        }
    }
}
let updateRecord=async(params)=>{
    try {
        var postdata = {
            database:'user',
            model: 'users_v2',
            docType: 1,
            query: {
                "filter" : { "emailObject.email": params.email },
                "update" : { "emailObject.email_verified": params.is_active, "emailObject.link": "" }
            }
          };
        
          let responsedata = await invoke.makeHttpCall("post", "insert", postdata);
          if(responsedata && responsedata.data){
            return {success:true,message: responsedata.data}
          }else{
            return false
          }
          
    } catch (error) {
        if(error && error.code=='ECONNREFUSED'){
            return {success:false,message:msg[0].MSG000,status:msg[0].status}
        }
        else{
            return error
        }
    }
}
let updateUserProfile=async(params)=>{
    try {
        var temp_json = {
            profile_img: params.profile_img,
            year_of_birth: params.year_of_birth,
            qualification: params.qualification,
            social_media: params.social_media,
            job_function: params.is_student_or_professional,
            gender: params.gender,
            languages_known: params.languages_known,
            country: params.country,
            state: params.state,
            city_town: params.city_town,
            about_you: params.about_you,
            certificate: params.dbCertificates,
            student: params.student,
            professional: params.professional,
            progress: params.progress,
            addressline1: params.addressline1,
            addressline2: params.addressline2,
            pincode: params.pincode,
            iAgree: params.iAgree,
            neft: params.neft,
            throughTPO: params.throughTPO,
            payment: params.payment,
            college_name: params.collegeName,
            college_stream: params.college_stream,
            country_name: params.country_name,
            state_name: params.state_name,
            district_name: params.district_name,
            is_professional: params.is_professional,
            professional:params.professional,
            cgpa : params.cgpa,
            startDate: params.startDate,
            endDate: params.endDate,
            emergencyContact : params.emergencyContact,
            workExperience: params.workExperience,
            internShip: params.internShip,
            certification: params.certification,
            presentAddress: params.presentAddress,
            permanentAddress: params.permanentAddress,
            aadhaar_Number: params.aadhaar_Number,
            currentlyWorking:params.currentlyWorking,
            isSameAddress:params.isSameAddress,
            skillSet: {
                skills1: params.skillSet.skills1,
                skills2: params.skillSet.skills2,
                skills3: params.skillSet.skills3,
            }
        };
        var postdata = {
            database:'user',
            model: 'users_v2',
            docType: 1,
            query: {
                "filter" : { "user_id": params.user_id },
                "update" :{'profileObject':temp_json, year:params.year,semester:params.semester,department: params.deptName,updated_on:moment(new Date())}
            }
          };
        
          let responsedata = await invoke.makeHttpCall("post", "insert", postdata);
          if(responsedata && responsedata.data){
            return {success:true,message: responsedata.data}
          }else{
            return false
          }
          
    } catch (error) {
        if(error && error.code=='ECONNREFUSED'){
            return {success:false,message:msg[0].MSG000,status:msg[0].status}
        }
        else{
            return error
        }
    }
}
let insertProfileDtl=async(params)=>{
    try {
        var postdata = {
            database:'user',
            model: 'user_profile',
            docType: 0,
            query: params
          };
        
          let responsedata = await invoke.makeHttpCall("post", "insert", postdata);
          if(responsedata && responsedata.data){
            return {success:true,message: 'Profile updated successfully.'}
          }else{
            return false
          }
          
    } catch (error) {
        if(error && error.code=='ECONNREFUSED'){
            return {success:false,message:msg[0].MSG000,status:msg[0].status}
        }else if(error && error.response && error.response.data && error.response.data.errors){
            return {success:false,message:error.response.data.errors}
        }
        else{
            return error
        }
    }
}
let getProfileData=async(params)=>{
    try {
        var postdata = {
            database:'user',
            "docType":1,            
            "model":"users_v2",
            "query":[
                { "$match": { "user_id":params.user_id } },
                {
                    '$lookup': {
                      'from': 'player_module_dtl', 
                      'localField': 'user_id', 
                      'foreignField': 'user_id', 
                      'as': 'playerModule'
                    }
                },
                {
                    "$addFields": {
                        "profileObject.profile_img": {
                             $cond: [
                                { 
                                    "$ifNull": [ 
                                        "$profileObject.profile_img", 
                                        false 
                                    ] 
                                },
                                "$profileObject.profile_img",
                                ""
                            ]
                        },
                        "profileObject.department" : {
                            "$cond": [
                                {
                                    "$ifNull": [
                                        "$department",
                                        false
                                    ]
                                },
                                "$department",
                                ""
                            ]
                        },
                        'enrolledCount': {
                          '$size': '$playerModule'
                        }, 
                        'completedCount': {
                          '$size': {
                            '$filter': {
                              'input': '$playerModule', 
                              'as': 'new', 
                              'cond': {
                                '$eq': [
                                  '$$new.status', 'completed'
                                ]
                              }
                            }
                          }
                        },
                        'profileObject.college_year':"$year",
                        'profileObject.semester':"$semester"
                    }
                },
                {$project:{
                    _id:0,
                    user_id:1,
                    is_admin:1,
                    username:1,
                    created_on:1,
                    email:"$emailObject.email",
                    full_name:1,
                    mobile_no:"$mobileObject.mobile_no",                    
                    profileObject:1,
                    department:1,
                    enrolledCount:1,
                    completedCount:1
                    }}
                    ]
            }
          let responsedata = await invoke.makeHttpCall("post", "aggregateData", postdata);
          if(responsedata && responsedata.data && responsedata.data.length!=0){
            var pro_data=responsedata.data[0]
            ////// get Certificate Details
            var certificateQuery = {
              database: "user",
              docType: 1,
              model: "user_certificate",
              query: [
                { $match: { userId: params.user_id } },
                {
                  $project: {
                    _id: 0,
                    // courseName : 1,
                    completedOn: "$createdOn",
                    certificateBlobURL: "$uploadCertificate.certificateBlobURL",
                    batchId: "$batchId",
                    courseId: "$courseId",
                    course_name: "$courseName",
                    certificationStartDate: "$batchStartDate",
                    certificationEndDat: "$batchEndDate",
                    grade: 1,
                    templateType: 1,
                    qrCode: 1,
                    collegeName: 1,
                    skillsAcquired: 1,
                    orgCertificateLogo: 1,
                    isDownloaded: 1,
                    linkedIn: {
                      $cond: [
                        "$linkedIn",
                        "$linkedIn",
                        {
                          isSharedToLinkedIn: false,
                          path: "",
                          publishedDate: null,
                        },
                      ],
                    },
                  },
                },
              ],
            };
            let certificateData = await invoke.makeHttpCall("post", "aggregateData", certificateQuery);
            if(certificateData && certificateData.data && certificateData.data.length!=0){
                responsedata.data[0].certificateDetails = certificateData.data
            }else{
                responsedata.data[0].certificateDetails = []
            }
            ///////////////////
              if(!_.isEmpty(pro_data.profileObject.progress)){
                return {success:true,message: responsedata.data}
              }else{
                responsedata.data[0].progress='10%'
                // let getAllLanguage
                // if(responsedata.data[0].user_profile.length != 0 && responsedata.data[0].user_profile[0].languages_known != undefined){
                //     if(responsedata.data[0].user_profile[0].languages_known!=""){
                //         getAllLanguage=await getAllLanguageData( responsedata.data[0].user_profile[0].languages_known)
                //     }
                // }
                // let getAllCountry
                // if(responsedata.data &&responsedata.data[0].user_profile.length!=0){
                //     getAllCountry=await getAllCountryData(params.user_id)
                //     responsedata.data[0].country_detail=getAllCountry.country_detail
                //     responsedata.data[0].state_detail=getAllCountry.state_detail
                //     responsedata.data[0].district_detail=getAllCountry.district_detail
                    
                // }
                // responsedata.data[0].country_detail=responsedata.data[0].profileObject.country.name
                // responsedata.data[0].state_detail=responsedata.data[0].profileObject.state.name
                // responsedata.data[0].district_detail=responsedata.data[0].profileObject.city_town.name
                // let getAllQualification=await getAllQualificationData( params)
                // if(getAllQualification.length!=0){
                //     responsedata.data[0].qualification=getAllQualification
                // }
                // if(getAllLanguage){
                //     responsedata.data[0].language_detail=responsedata.data[0].profileObject.languages_known
                // }
                responsedata.data[0].language_detail=responsedata.data[0].profileObject.languages_known
                //getcollegeName in profile
                let check_learner_profile;
                if (responsedata.data && responsedata.data[0]!='' && !responsedata.data[0].profileObject.college_name){
                    check_learner_profile = true
                } else if (responsedata.data && responsedata.data[0]!=''){
                    check_learner_profile = true
                } else { 
                    check_learner_profile = false;
                }
                if (check_learner_profile == true){
                    let orgName;
                    let UserId = params.user_id;
                    // recursive function - start
                    const getOrgName = async function (parentgroupid) {
                        if (parentgroupid!=null){
                            UserId = null;
                        }
                        let hierarchyData = await gethierarchyCollegeName(UserId , parentgroupid)
                        if(hierarchyData && hierarchyData.message && hierarchyData.message.length && hierarchyData.success){
                            let recursiveData;
                            if (parentgroupid!=null){
                                recursiveData = hierarchyData.message
                            }else{
                                recursiveData = hierarchyData.message[0].grpDetails;
                            }
                            if (recursiveData){
                                let grpData = _.find(recursiveData, {group_type : "organization"})
                                if (grpData != undefined){
                                    let orgData = await getCollegeName(grpData.group_id)
                                    if (orgData && orgData.message && orgData.message.length && orgData.success){
                                        orgName = orgData.message[0].organization_name
                                    }else{
                                        orgName = grpData.group_name
                                    }
                                    return orgName
                                }else{
                                    parentgroupid = recursiveData[0].parent_group_id;
                                    await getOrgName(parentgroupid)
                                }
                            }
                        }
                    }
                    // recursive function - end
                    await getOrgName(null)
                    if (orgName!=undefined){
                        if(responsedata.data[0].profileObject.college_name === null){
                            responsedata.data[0].profileObject = {"collegeName": orgName}
                        }else{
                            responsedata.data[0].profileObject.college_name = orgName
                        }
                    } else{
                        if(responsedata.data[0]==''){
                            responsedata.data[0].profileObject = {"college_name": 'default'}
                        }else{
                            responsedata.data[0].profileObject.college_name='default'
                        }
                    }
                    if(responsedata.data[0].certificateDetails.length>0){
                    var batchIds = responsedata.data[0].certificateDetails.map(el => el.batchId)
                    var courseIds = responsedata.data[0].certificateDetails.map(el => el.courseId)
                    let getBatchName = await getBatchNameDtl(batchIds,courseIds)
                    if (getBatchName.success) {
                        responsedata.data[0].certificateDetails.forEach((el) => {
                            var batchDtls = getBatchName.data.find((bn) => el.batchId == bn.batchid && el.courseId == bn.courseId)
                            if (batchDtls) {
                                el.batchName = batchDtls.batchname
                                el.courseName = batchDtls.courseName
                            }
                        })
                    }
                }
            }
                return {success:true,message: responsedata.data}
              }
          }else if(responsedata && responsedata.data && responsedata.data.length==0){
            return {success:false,message:'User does not exist'}
          }
          else{
            return false
          }
    } catch (error) {
        if(error && error.code=='ECONNREFUSED'){
            console.log(error)
            return {success:false,message:msg[0].MSG000,status:msg[0].status}
        }
        else{
            console.log(error)
            return error
        }
    }
}
let profileValidation=async(params)=>{
    try {
      if(params && params.year_of_birth){
       if(isValidBirthdate(params.year_of_birth)){
        return {success:true,message:' Please give valid DOB.'}
       }else{
        return {success:false,message:' DOB is valid'}
       }
         
      }
    } catch (error) {
        return error
    }
}
let getUserName=async(params)=>{
    try {
        var postdata = {
            database:'user',
            model: 'users_v2',
            docType: 1,
            query: {
                user_id:params
            }
          };
        
          let responsedata = await invoke.makeHttpCall("post", "readData", postdata);
          if(responsedata && responsedata.data){
            return {success:true,message: responsedata.data}
          }else{
            return false
          }
    } catch (error) {
        if(error && error.code=='ECONNREFUSED'){
            return {success:false,message:msg[0].MSG000,status:msg[0].status}
        }else if(error && error.response && error.response.data){
            return {success:false,message:error.response.data,error:'Duplicate username'}
        }
        else{
            return error
        }
    }
}
let insertOpt=async(params)=>{
    try {
     
        var postdata = {
            database:'user',
            model: 'forgot_password',
            docType: 0,
            query: params
          };
        
          let responsedata = await invoke.makeHttpCall("post", "insert", postdata);
          if(responsedata && responsedata.data){
            return {success:true,message: responsedata.data}
          }else{
            return false
          }
          
    } catch (error) {
        if(error && error.code=='ECONNREFUSED'){
            return {success:false,message:msg[0].MSG000,status:msg[0].status}
        }
        else{
            return error
        }
        
    }
}
let getUserDtl=async(params)=>{
    try {
        var postdata = {
            database:'user',
            model: 'users_v2',
            docType: 1,
            query: {
                "emailObject.email":params.username,
                is_active:true
            }
          };
        
          let responsedata = await invoke.makeHttpCall("post", "readData", postdata);
          if(responsedata && responsedata.data && responsedata.data.length!=0){
            return {success:true,message: responsedata.data}
          }else if(responsedata && responsedata.data && responsedata.data.length==0){
            return {success:false,message: 'Username not registered.'}
          }
          else{
            return false
          }
    } catch (error) {
        if(error && error.code=='ECONNREFUSED'){
            return {success:false,message:msg[0].MSG000,status:msg[0].status}
        }
        else{
            return error
        }
    }
}
let getMobileNumber=async(params)=>{
    try {
        var postdata = {
            database:'user',
            model: 'users_v2',
            docType: 1,
            query: {
                user_id:params.user_id
            }
          };
        
          let responsedata = await invoke.makeHttpCall("post", "readData", postdata);
          if(responsedata && responsedata.data){
            return {success:true,message: responsedata.data}
          }else{
            return false
          }
    } catch (error) {
        if(error && error.code=='ECONNREFUSED'){
            return {success:false,message:msg[0].MSG000,status:msg[0].status}
        }
        else{
            return error
        }
    }
}


let updateUserRecord=async(params,userObj)=>{
    try {
        var key = params.password
        var salt = 'salt'
        var res = pbkdf2(key, salt, 1, 64);
       
        params.password=res.toString('hex')
        ///////////#15757 - first time change password
        var next_reset;
        if(params.is_admin == false){
            next_reset = moment(new Date()).add(60,'days');
        }else{
            next_reset = moment(new Date()).add(45,'days');
        }
        if(params.password!=userObj[0].reset_password){
            var findUserRec = _.filter(userObj[0].password_history.password_array, function(x) { return x == params.password });
            if (_.isEmpty(findUserRec)) {
                userObj[0].password_history.password_array.push(params.password);                     
                if(userObj[0].password_history.password_array.length > 3){
                    arr_history =  userObj[0].password_history.password_array.slice(1);
                }else{
                    arr_history =  userObj[0].password_history.password_array;
                }                        
            }else{
                return { success: false, response: 5};
            }
        }else{
            return { success: false, message: 'New password cannot be same as current password.' }
        }
        let  updateParams = { "password": params.password,"reset_password":params.password,"is_password_updated":true,
        "password_history.reset_date": new Date(),
        "password_history.next_reset_date":next_reset,
        "password_history.password_array":arr_history};
        var postdata = {
            database:'user',
            model: 'users_v2',
            docType: 1,
            query: {
                "filter" : { "emailObject.email": params.username },
                "update" : updateParams
            }
          };
        
          let responsedata = await invoke.makeHttpCall("post", "insert", postdata);
          if(responsedata && responsedata.data){
            mcertpwdsyncservice.syncPassword({password:params.password,email:params.username})
            return {success:true,message: responsedata.data}
          }else{
            return false
          }
          
    } catch (error) {
        if(error && error.code=='ECONNREFUSED'){
            return {success:false,message:msg[0].MSG000,status:msg[0].status}
        }
        else{
            return error
        }
    }
};

let updateForumUserPassword = async (params, responsedata) => {
    try {
        var hashedPassword;
        bcrypt.genSalt(10, function (err, salt) {
            bcrypt.hash(params.password, salt, function (error, hash) {
                // Store hash in your password DB.
                hashedPassword = hash;
            });
        });
        // var postdata = {
        //     database: 'user',
        //     model: 'users_v2',
        //     docType: 1,
        //     query: { username: params.username }
        // };
        
        // let responsedata = await invoke.makeHttpCall("post", "readData", postdata);
        if (responsedata && responsedata.data && responsedata.data[0].nodebb_response &&
            responsedata.data[0].nodebb_response.uid) {
            var forumUser = responsedata.data[0].nodebb_response.uid

            var searchData = {
                database: 'user',
                model: 'objects',
                docType: 1,
                query: { "_key" : "user:"+forumUser }
            };
            let resdata = await invoke.makeHttpCall("post", "readData", searchData);
            let record = resdata.data[0];
            record.password = hashedPassword
            var insertData = {
                database: 'user',
                model: 'objects',
                docType: 0,
                query: record
            };
            let responseforum = await invoke.makeHttpCall("post", "insert", insertData);
            return responseforum && responseforum.data ? true : false;
            // if (responseforum && responseforum.data) {
            //     return true;
            // } else {
            //     return false;
            // }
        } else return false;
    } catch (error) {
        return error
    }
}

let updateMobile=async(params)=>{
    try {
        var postdata = {
            database:'user',
            model: 'users_v2',
            docType: 1,
            query: {
                "filter" : { "user_id": params.user_id },
                "update" : { "mobileObject.mobile_no": params.mobile_number}
            }
          };
        
          let responsedata = await invoke.makeHttpCall("post", "insert", postdata);
          if(responsedata && responsedata.data){
            return {success:true,message: responsedata.data}
          }else{
            return false
          }
          
    } catch (error) {
        if(error && error.code=='ECONNREFUSED'){
            return {success:false,message:msg[0].MSG000,status:msg[0].status}
        }
        else{
            return error
        }
    }
}
let getAllLanguageData=async(params)=>{
    try {
        var allLang=[]
        for (const iterator of params) {
            var postdata = {
                database:'user',
                model: 'language',
                docType: 1,
                query: {
                    _id:iterator
                }
              };
            
              let responsedata = await invoke.makeHttpCall("post", "readData", postdata);
              if(responsedata && responsedata.data){
                allLang.push( responsedata.data[0])
              }else{
                return false
              }
        }
        return allLang
    } catch (error) {
        return error   
    }
}
let getAllQualificationData=async(params)=>{
    try {
            var postdata = {
                database:'user',
                model: 'user_profile',
                docType: 1,
                query:[
                    {"$match":{"user_id":params.user_id}},{"$unwind":"$qualification"},
                     {"$addFields":{"level_id":{"$toObjectId":"$qualification.qualification"}}},
                     {"$lookup":{"from":"levels","localField":"level_id","foreignField":"_id","as":"level_detail"}},
                     {"$addFields":{"institute_id":{"$convert":{"input":"$qualification.institute","to":"objectId","onError":0}}}},
                     {"$match":{"institute_id":{"$ne":0}}},{"$lookup":{"from":"institutes","localField":"institute_id","foreignField":"_id","as":"institute_detail"}},
                     {"$addFields":{"discipline_id":{"$convert":{"input":"$qualification.discipline","to":"objectId","onError":0}}}},
                     {"$lookup":{"from":"disciplines","localField":"discipline_id","foreignField":"_id","as":"discipline_detail"}},
                     
                    {"$addFields":{"specification_id":{"$convert":{"input":"$qualification.institute","to":"objectId","onError":0}}}},
                     {"$lookup":{"from":"specifications","localField":"specification_id","foreignField":"_id","as":"specification_detail"}},
                    {"$addFields":{"board_university_id":{"$convert":{"input":"$qualification.board_university","to":"objectId","onError":0}}}},
                    
                     {"$lookup":{"from":"board_masters","localField":"board_university_id","foreignField":"_id","as":"board_detail"}},
                    
                    // {"$addFields":{"university_id":{"$toObjectId":"$qualification.board_university"}}},
                    // {"$lookup":{"from":"university_masters","localField":"university_id","foreignField":"_id","as":"university_detail"}}
                    // 
                    ]
              };
            
              let responsedata = await invoke.makeHttpCall("post", "aggregateData", postdata);
              var finalDataArray=[]
              if(responsedata && responsedata.data){
                  for (const iterator of responsedata.data) {
                     var jsonData={
                         board:iterator.board_detail,
                         discipline:iterator.discipline_detail,
                         institute_detail:iterator.institute_detail,
                         level_detail:iterator.level_detail,
                         specification_detail:iterator.specification_detail,
                         univeristy:iterator.university_detail,
                         year_of_passing:iterator.qualification.year_of_passing,
                         percentage:iterator.qualification.percentage
                  }
                  finalDataArray.push(jsonData)
                
              }
            }
              return finalDataArray
    } catch (error) {
        return error   
    }
}
let getAllCountryData=async(params)=>{
    try {
        var postdata = {
            database:'user',
            "docType":1,
            
            "model":"users_v2",
            "query":[
                { "$match": { "user_id":params } },                
                    {
                    $lookup:{
                        from:"country_masters",
                        localField:"profileObject.country.id",
                        foreignField:"_id",
                        as:"country_detail"
                    }
                    },
                    ////state
                    {$addFields:{state:{$toObjectId:"$user_profile.state"}}},
                    {
                    $lookup:{
                        from:"state_masters",
                        localField:"profileObject.state.id",
                        foreignField:"_id",
                        as:"state_detail"
                    }
                    },
                    ///city_and_town
                    {$addFields:{city:{$toObjectId:"$user_profile.city_town"}}},
                    {
                    $lookup:{
                        from:"district_masters",
                        localField:"profileObject.city.id",
                        foreignField:"_id",
                        as:"district_detail"
                    }
                    }
                  ]
            }
        
          let responsedataCountry = await invoke.makeHttpCall("post", "aggregateData", postdata);
          if(responsedataCountry && responsedataCountry.data && responsedataCountry.data.length!=0){
            var jsonData={
                country_detail:responsedataCountry.data[0].country_detail,
                state_detail:responsedataCountry.data[0].state_detail,
                district_detail:responsedataCountry.data[0].district_detail,
            }
            return jsonData 
          }
    } catch (error) {
        return error
    }
}
let verifyPassword=async(params,old_password)=>{
    try {
        // var key1 = old_password
        var key2 = params.password;
        var salt = 'salt'
        // var res1 = pbkdf2(key1, salt, 1, 64);
        var res2 = pbkdf2(key2, salt, 1, 64);
        // old_password = res1.toString('hex')
        let password = res2.toString('hex');
        if (old_password==password) {
            return { success: false, message: 'You cannot use previous password!' };
        }else{
            return { success: true, message: 'You can!' };
        }
    } catch (error) {
        if(error && error.code=='ECONNREFUSED'){
            return {success:false,message:msg[0].MSG000,status:msg[0].status};
        } else{
            return error;
        }   
    }
}
let resendOtp=async(otp,params)=>{
    try {
        var postdata = {
            database:'user',
            model: 'users_v2',
            docType: 1,
            query: {
                "filter" : { "user_id": params.user_id },
                "update" : { "mobileObject.otp": otp ,"mobileObject.expire_at":moment(new Date()).add(1,'minutes')}
            }
          };
        
          let responsedata = await invoke.makeHttpCall("post", "insert", postdata);
          if(responsedata && responsedata.data){
            sendSMS("LxpEdu", "Your requested otp is - " + otp, responsedata.data[0].mobile_number);
            return {success:true,message: responsedata.data}
          }else{
            return false
          }
          
    } catch (error) {
       return error
    }
}

// for storing the forgot pasword link expiration
let forgotpasswordlink=async(data)=>{
    try {
        var postdata = {
            database:'user',
            model: 'users_v2',
            docType: 1,
            query: {
                "filter" : { "username": data.user_name },
                "update" : {"emailObject.email_verified": false,
                "forgotpassword":{ 
                    "created_at": moment(new Date()),
                    "expire_at": moment(new Date()).add(5,'minutes'),
                    "noOfTimes": 1,
                    "inADay": 3,
                    "noOfHit": 1,
                    "timer": moment(new Date()).add(1,'minutes'),
                    "expire_forgot_time": moment(new Date()).add(1,'days')
                }
            }
            }
          };
        
          let responsedata = await invoke.makeHttpCall("post", "insert", postdata);
          if(responsedata && responsedata.data){
            return {success:true,message: responsedata.data}
          }else{
            return false
          }
    } catch (error) {
        if(error && error.code=='ECONNREFUSED'){
            return {success:false,message:msg[0].MSG000,status:msg[0].status}
        } else{
            return error
        }     
    }
}

// updates a record in email forgot passwrd collection
let findRecordForgotPassword=async(params)=>{
    try {
        var postdata = {
            database:'user',
            model: 'users_v2',
            docType: 1,
            query: [
                { $match: params.hasOwnProperty('adminType') && params.adminType == 'faculty'? {"emailObject.email" : params.user_name} : { username: params.user_name}},
                { $project : { user_id  : 1, username: 1, "email_verify.link":"$emailObject.link", "email_verify.flag": "$emailObject.email_verified", expire_at: "$forgotpassword.expire_at", noOfTimes: "$forgotpassword.noOfTimes", timer: "$forgotpassword.timer", inADay: "$forgotpassword.inADay", noOfHit: "$forgotpassword.noOfHit", created_at: "$forgotpassword.created_at", expire_forgot_time: "$forgotpassword.expire_forgot_time",TFAreset:1}}
            ]
          };
          let responsedata = await invoke.makeHttpCall("post", "aggregateData", postdata);
          if(responsedata && responsedata.data && responsedata.data.length!=0){
            return {success:true,message: responsedata.data}
          }else if(responsedata && responsedata.data && responsedata.data.length==0){
            return {success:false,message: responsedata.data}
          }else{
            return false
          }
    } catch (error) {
        if(error && error.code=='ECONNREFUSED'){
            return {success:false,message:msg[0].MSG000,status:msg[0].status}
        } else{
            return error
        }
    }
}

// updates a record in email forgot passwrd collection
let updateforgotpasswordlink=async(params,timer,newNoOfTimes)=>{
    try {
        
        params.noOfTimes=timer[0].noOfTimes+1
        params.noOfHit=timer[0].noOfHit+1
        params.created_at = moment(new Date());
        params.expire_at = moment(new Date()).add(30,'minutes');
        if(newNoOfTimes.status=='timer'){
            params.noOfTimes=newNoOfTimes.value
            params.timer = moment(new Date()).add(1,'minutes'); 
            params.inADay=3
            params.expire_forgot_time= moment(new Date()).add(1,'days');  
        }else if(newNoOfTimes.status=='hit'){
            params.inADay=3
            params.noOfTimes=newNoOfTimes.value
            params.noOfHit=newNoOfTimes.value
            params.timer = moment(new Date()).add(1,'minutes');  
            params.expire_forgot_time= moment(new Date()).add(1,'days'); 
        }
        var postdata = {
            database:'user',
            model: 'users_v2',
            docType: 1,
            query: {
                "filter" : { "user_id": params.user_id },
                "update" : {"emailObject.email_verified": false,
                "forgotpassword":{
                    "created_at": params.created_at,
                    "expire_at": params.expire_at,
                    "noOfTimes": params.noOfTimes,
                    "inADay": params.inADay,
                    "noOfHit": params.noOfHit,
                    "timer": params.timer,
                    "expire_forgot_time": params.expire_forgot_time
                }
            }
            }
          };        
        
          let responsedata = await invoke.makeHttpCall("post", "insert", postdata);
          if(responsedata && responsedata.data){
            return {success:true,message: responsedata.data}
          }else{
            return false
          }
          
    } catch (error) {
       return error
    }
}

let findRecordUsername=async(modelName,params)=>{
    try {
        var postdata = {
            database:'user',
            model: modelName,
            docType: 1,
            query: params
          };
        
          let getUserRecord = await invoke.makeHttpCall("post", "readData", postdata);
          if(getUserRecord && getUserRecord.data){
            return {success:true,message: getUserRecord.data}
          }else{
            return false
          }
    } catch (error) {
        if(error && error.code=='ECONNREFUSED'){
            return {success:false,message:msg[0].MSG000,status:msg[0].status}
        }
        else{
            return error
        }
    }
}
let chekOtpValidation=async()=>{
    try {
        var postdata = {
            database:'user',
            model: 'otp_status',
            docType: 1,
            query: {}
          };
        
          let getUserRecord = await invoke.makeHttpCall("post", "readData", postdata);
          if(getUserRecord && getUserRecord.data){
            return {success:true,message:'Mobile number is verified successfully', data:getUserRecord.data[0]}
          }else{
            return false
          }
    } catch (error) {
        if(error && error.code=='ECONNREFUSED'){
            return {success:false,message:msg[0].MSG000,status:msg[0].status}
        }
        else{
            return error
        }
    }
}

let bulkregistrationkaushalya = async (data) => {
    try {
        var insert_user_data = [];
        var insert_email_data = [];
        var insert_mobile_data = [];
        var insert_profile_data = [];
        var insert_user_group_mapping_data = [];
        var get_mapping_data = {
            database: 'user',
            model: 'user_group',
            docType: 1,
            query: { is_active: true }
        }
        let getgrouprecord = await invoke.makeHttpCall("post", "readData", get_mapping_data);
        for (const iterator of data) {
            var username = iterator.email.split('@');
            iterator.Username = username[0];
            iterator.Username = iterator.Username.toLowerCase();
            iterator.user_id = otpGenerator.generate(6, { upperCase: false, specialChars: false });
            iterator.Password = iterator.mobile + "LnT$"
            var key = iterator.Password
            var salt = 'salt'
            var res = pbkdf2(key, salt, 1, 64);
            iterator.Password = res.toString('hex')
            iterator.reset_password = res.toString('hex')
            var user_data_insert = {
                "is_admin": false,
                "is_active": true,
                "is_blocked": false,
                "is_profile_updated": true,
                "user_id": iterator.user_id,
                "username": iterator.Username,
                "password": iterator.Password,
                "created_by_ip": "",
                "reset_password": iterator.reset_password,
                "created_on": new Date()
            }
            insert_user_data.push(user_data_insert);
            var email_data_insert = {
                "term_condition": true,
                "is_active": true,
                "full_name": iterator.fullname,
                "email": iterator.email,
                "user_id": iterator.user_id,
                "email_verify": {
                    "flag": false
                }
            }
            insert_email_data.push(email_data_insert);
            var mobile_data_insert = {
                "otp": null,
                "is_active": true,
                "user_id": iterator.user_id,
                "mobile_number": iterator.mobile,
                "expire_at": moment(new Date()).add(12, 'hours')
            }
            insert_mobile_data.push(mobile_data_insert);
            var pincode_conversion = iterator.address.split('-');
            var pincode = pincode_conversion[pincode_conversion.length - 1];
            pincode = pincode.replace(/.<[^>]*>/g, '')
            // iterator.address = iterator.address.split(',');
            var profile_data_insert = {
                "languages_known": [""],
                "certificate": [""],
                "user_id": iterator.user_id,
                "profile_img": "",
                "year_of_birth": new Date(),
                "qualification" : [
                    {
                        "specification" : "",
                        "board_university" : "5ee2273cb91728d22376a5cf",
                        "discipline" : "NA",
                        "institute" : "",
                        "qualification" : "5e7dedc1dba4466d9704b3f2",
                        "year_of_passing" : "",
                        "percentage" : 0
                    }
                ],
                "social_media": [],
                "progress": "60",
                "gender": "0",
                "country": "5bd0597eb339b81c30d3e7f2",
                "state": "null",
                "city_town": "null",
                "about_you": "",
                "is_student_or_professional" : "student",
                "professional": {
                    "total_experience" : null,
                    "organization" : "",
                    "job_role" : ""
                },
                "payment": {
                    "pay_status": true,
                    "payment_mode": iterator.payment_type.toLowerCase(),
                    "ref_no": iterator.payment
                },
                // "addressline1": iterator.address[0].replace(/.<[^>]*>/g, '') + ',' + iterator.address[1].replace(/.<[^>]*>/g, ''),
                // "addressline2": iterator.address[2].replace(/.<[^>]*>/g, '') + ',' + iterator.address[3].replace(/.<[^>]*>/g, ''),
                // "pincode": parseInt(pincode),
                "addressline1": iterator.address,
                "addressline2": iterator.address,
                "pincode": 0,
                "iAgree": true,
                "throughTPO": false,
                "college_name": iterator.college_name,
                "college_stream": iterator.college_stream,
                "state_name": "",
                "district_name": "",
                "created_by_ip": "0.0.0.0",
                "created_on": new Date()
            }
            if(profile_data_insert.payment.payment_mode == "tpo"){
                profile_data_insert.throughTPO = true
            }
            insert_profile_data.push(profile_data_insert);
            var group_name_check = _.find(getgrouprecord.data, { group_id: iterator.Group })
            if (group_name_check != undefined) {
                var mapping_data_insert = {
                    "admin": [],
                    "group_id": [group_name_check.group_id],
                    "group_name": group_name_check.group_name,
                    "user_id": iterator.user_id,
                    "created_on": new Date(),
                    "updated_on": new Date(),
                    "created_by": "admin"
                }
                insert_user_group_mapping_data.push(mapping_data_insert);
            }
        }
        if (insert_user_data.length > 0 && insert_email_data.length > 0 && insert_mobile_data.length > 0 && insert_profile_data.length > 0 && insert_user_group_mapping_data.length > 0) {
            var insert_user = {
                database: 'user',
                model: 'users_v2',
                docType: 0,
                query: insert_user_data
            }
            await invoke.makeHttpCall("post", "insertMany", insert_user);
            var insert_email_registers = {
                database: 'user',
                model: 'email_register',
                docType: 0,
                query: insert_email_data
            }
            await invoke.makeHttpCall("post", "insertMany", insert_email_registers);
            var insert_mobile_registers = {
                database: 'user',
                model: 'mobile_register',
                docType: 0,
                query: insert_mobile_data
            }
            await invoke.makeHttpCall("post", "insertMany", insert_mobile_registers);
            var insert_user_profile = {
                database: 'user',
                model: 'user_profile',
                docType: 0,
                query: insert_profile_data
            }
            await invoke.makeHttpCall("post", "insertMany", insert_user_profile);
            var insert_user_group_mapping = {
                database: 'user',
                model: 'user_group_mapping',
                docType: 0,
                query: insert_user_group_mapping_data
            }
            await invoke.makeHttpCall("post", "insertMany", insert_user_group_mapping);
            return true;
        } else {
            return false;
        }
    } catch (error) {
        return error;
    }
};

//This API is not used
let bulkregistrationlxp = async (data) => {
    try {
        var insert_user_data = [];
        var nodebb_user_data = [];
        var insert_email_data = [];
        var insert_mobile_data = [];
        var insert_profile_data = [];
        var insert_user_group_mapping_data = [];
        var insert_nodebb_array = [];
        var email_array = [];
        var get_mapping_data = {
            database: 'user',
            model: 'user_group',
            docType: 1,
            query: { is_active: true }
        }
        let getgrouprecord = await invoke.makeHttpCall("post", "readData", get_mapping_data);
        for (const iterator of data) {
            iterator.Username = iterator.mobile;
            iterator.Username = iterator.Username.toLowerCase();
            iterator.user_id = otpGenerator.generate(6, { upperCase: false, specialChars: false });
            iterator.Password = iterator.mobile + "LnT$";
            var key = iterator.Password
            var salt = 'salt'
            var res = pbkdf2(key, salt, 1, 64);
            iterator.Password = res.toString('hex')
            iterator.reset_password = res.toString('hex')
            var user_data_insert = {
                "is_admin": false,
                "is_active": true,
                "is_blocked": false,
                "is_profile_updated": true,
                "user_id": iterator.user_id,
                "username": iterator.Username,
                "password": iterator.Password,
                "title" : iterator.title,
                "created_by_ip": "",
                "reset_password": iterator.reset_password,
                "created_on": new Date()
            }
            insert_user_data.push(user_data_insert);
            var email_data_insert = {
                "term_condition": true,
                "is_active": true,
                "full_name": iterator.fullname,
                "email": iterator.email,
                "user_id": iterator.user_id,
                "email_verify": {
                    "flag": false
                }
            }
            insert_email_data.push(email_data_insert);
            var mobile_data_insert = {
                "otp": null,
                "is_active": true,
                "user_id": iterator.user_id,
                "mobile_number": iterator.mobile,
                "expire_at": moment(new Date()).add(12, 'hours')
            }
            insert_mobile_data.push(mobile_data_insert);
            var profile_data_insert = {
                "languages_known": [""],
                "certificate": [""],
                "user_id": iterator.user_id,
                "profile_img": "",
                "year_of_birth": new Date(),
                "qualification" : [
                    {
                        "specification" : "",
                        "board_university" : "5ee2273cb91728d22376a5cf",
                        "discipline" : "NA",
                        "institute" : "",
                        "qualification" : "5e7dedc1dba4466d9704b3f2",
                        "year_of_passing" : "",
                        "percentage" : 0
                    }
                ],
                "social_media": [],
                "progress": "60",
                "gender": "0",
                "country": "5bd0597eb339b81c30d3e7f2",
                "state": "null",
                "city_town": "null",
                "about_you": "",
                "is_student_or_professional" : "student",
                "professional": {
                    "total_experience" : null,
                    "organization" : "",
                    "job_role" : ""
                },
                "payment": {
                    "pay_status": true,
                    "payment_mode": null,
                    "ref_no": null
                },
                "addressline1": "null",
                "addressline2": "null",
                "pincode": 0,
                "iAgree": true,
                "throughTPO": false,
                "college_name": "",
                "college_stream": "",
                "state_name": "",
                "district_name": "",
                "created_by_ip": "0.0.0.0",
                "created_on": new Date()
            }
            if(profile_data_insert.payment.payment_mode == "tpo"){
                profile_data_insert.throughTPO = true
            }
            insert_profile_data.push(profile_data_insert);
            var group_name_check = _.find(getgrouprecord.data, { group_id: iterator.Group })
            if (group_name_check != undefined) {
                var mapping_data_insert = {
                    "admin": [],
                    "group_id": [group_name_check.group_id],
                    "group_name": group_name_check.group_name,
                    "user_id": iterator.user_id,
                    "created_on": new Date(),
                    "updated_on": new Date(),
                    "created_by": "admin"
                }
                insert_user_group_mapping_data.push(mapping_data_insert);
            }
            var emailoptions = {
                email: iterator.email,
                mail_link: process.env.MAIL_LINK,
                username: iterator.Username,
                password: key,
                name: iterator.fullname.charAt(0).toUpperCase() + iterator.fullname.slice(1),
                support_link: "reachus@edutech.org",
                domain: "LXP"
            }
            email_array.push(emailoptions);
            var nodebb_insert_data_format = {
                user_details: user_data_insert,
                email: iterator.email,
                username: iterator.user_id,
                password: key,
                "password-confirm": key,
                referrer: '0.0.0.0',
                userLang: "en-US"
            }
            insert_nodebb_array.push(nodebb_insert_data_format);
        }
        if(insert_nodebb_array.length > 0){
            for (const iterator of insert_nodebb_array) {
                var nodebbresult = await role_service.nodebbregistration(iterator);
                if(nodebbresult.uid != undefined){
                    iterator.user_details.nodebb_response = {"uid" : nodebbresult.uid,"referrer" : nodebbresult.referrer}
                    nodebb_user_data.push(iterator.user_details);
                }
            }
        }
        if (insert_user_data.length > 0 && insert_email_data.length > 0 && insert_mobile_data.length > 0 && insert_profile_data.length > 0 && insert_user_group_mapping_data.length > 0) {
            var insert_user = {
                database: 'user',
                model: 'users_v2',
                docType: 0,
                query: nodebb_user_data
            }
            await invoke.makeHttpCall("post", "insertMany", insert_user);
            var insert_email_registers = {
                database: 'user',
                model: 'email_register',
                docType: 0,
                query: insert_email_data
            }
            await invoke.makeHttpCall("post", "insertMany", insert_email_registers);
            var insert_mobile_registers = {
                database: 'user',
                model: 'mobile_register',
                docType: 0,
                query: insert_mobile_data
            }
            await invoke.makeHttpCall("post", "insertMany", insert_mobile_registers);
            var insert_user_profile = {
                database: 'user',
                model: 'user_profile',
                docType: 0,
                query: insert_profile_data
            }
            await invoke.makeHttpCall("post", "insertMany", insert_user_profile);
            var insert_user_group_mapping = {
                database: 'user',
                model: 'user_group_mapping',
                docType: 0,
                query: insert_user_group_mapping_data
            }
            await invoke.makeHttpCall("post", "insertMany", insert_user_group_mapping);
                // process.env["NODE_TLS_REJECT_UNAUTHORIZED"] = 0;
                for (const iterator of email_array) {
                    await role_service.sendemailtoadmin(iterator);   
                }
                return true;
        } else {
            return false;
        }
    } catch (error) {
        return error;
    }
};

let addBulkUserUploadExcel = async (data) => {
    try {
        var insert_user_data = [];
        var insert_nodebb_array = [];
        var nodebb_user_data = [];
        var email_array = [];
        var get_mapping_data = {
            database: 'user',
            model: 'user_group',
            docType: 1,
            query: { group_id:data[0].Group }
        }
        let getgrouprecord = await invoke.makeHttpCall("post", "readData", get_mapping_data);
        //////////////////////////////////
        let type='',org_type='';
        let isTestingVal;
        let isUserActive;
        org_type = getgrouprecord.data && getgrouprecord.data[0] && getgrouprecord.data[0].org_type ? getgrouprecord.data[0].org_type : '';
        if (!org_type){
            let orgDetails = await getOrganizationDetails(data[0].Group);
            type = orgDetails && orgDetails.message && orgDetails.message[0] && orgDetails.message[0].type ? orgDetails.message[0].type : '';
            org_type = orgDetails && orgDetails.message && orgDetails.message[0] && orgDetails.message[0].org_type ? orgDetails.message[0].org_type : '';
            isTestingVal= orgDetails && orgDetails.message && orgDetails.message[0] && orgDetails.message[0].isTesting
            isUserActive= orgDetails && orgDetails.message && orgDetails.message[0] && orgDetails.message[0].isUserActive
        }else{
            type = 'organization'
            let orgDetails = await getOrganizationDetails(data[0].Group);
            isTestingVal= orgDetails && orgDetails.message && orgDetails.message[0] && orgDetails.message[0].isTesting
            isUserActive= orgDetails && orgDetails.message && orgDetails.message[0] && orgDetails.message[0].isUserActive
        }
        if(isUserActive==undefined){
            isUserActive  = true
        }
        for (const iterator of data) {
            iterator.Username = iterator.username;
            iterator.email = iterator.email.toLowerCase();
            iterator.Username = iterator.Username.toLowerCase();
            iterator.user_id = otpGenerator.generate(6, { upperCase: false, specialChars: false });
            iterator.Password = iterator.password;
            var key = iterator.Password
            var salt = 'salt'
            var res = pbkdf2(key, salt, 1, 64);
            iterator.Password = res.toString('hex')
            var group_name_check = _.find(getgrouprecord.data, { group_id: iterator.Group })
            var user_data_insert = {
                "user_id": iterator.user_id,
                "title" : iterator.title,
                "full_name" : iterator.fullname,
                "semester" : iterator.Semester,
                "year" : iterator.Year,
                "department" : iterator.Department,
                profileObject:{
                    "professional": {
                        "total_experience": iterator.total_experience?iterator.total_experience: 0,
                        "job_role": iterator.Designation,
                        "businessUnit": iterator.Business_unit
                    }
                },
                "college_id" : iterator.College_id,
                "employee_id" : iterator.Employee_id,
                "onboard" : true,
                "emailObject" : {
                    "email" : iterator.email,
                    "link" : "",
                    "email_verified" : true,
                    "term_condition" : true
                },
                "mobileObject" : {
                    "mobile_no" : iterator.mobile,
                    "isverfied" : true,
                    "otp" : 0,
                    "expire_at" : moment(new Date()).add(1, 'hours')
                },
                "username": iterator.Username,
                "password": iterator.Password, 
                "reset_password": iterator.Password,
                "is_admin": false,
                "is_blocked": false,
                "is_profile_updated": true,  
                "userSecretkey": Math.floor(100000000000000 + Math.random() * 900000000000000), 
                "status": true,
                "loginObject": {
                    "noOfTimes" : 0,
                    "totalNoOfTimes": 3,
                    "timer" : new Date()
                },
                "isTesting":isTestingVal,
                "is_password_updated": false,
                "created_on":new Date(),
                "created_by":iterator.organization_name,
                "is_active": isUserActive ? true : false,
                "group_mapping" : {
                    "admin" : group_name_check.admin_id,
                    "group_name" : group_name_check.group_name,
                    "group_id" : group_name_check.group_id                    
                    },
                "org_dtl":{
                    "org_name":iterator.organization_name,
                    "org_type":org_type,
                    "org_id":iterator.organization_id        
                }
            }
            insert_user_data.push(user_data_insert);            
         
            var emailoptions;
            if(type === 'organization'){
                emailoptions = {
                    email: iterator.email,
                    mail_link: process.env.MAIL_LINK,
                    username: iterator.Username,
                    password: key,
                    name: iterator.fullname.charAt(0).toUpperCase() + iterator.fullname.slice(1),
                    support_link: " collegeconnect.support@lntedutech.com",
                    domain: "LXP",
                    type : "adminusercreation",
                    email_type : "bulklearnerupload",
                    org_type : org_type
    
                }
            }         
            if(emailoptions) email_array.push(emailoptions);
            var nodebb_insert_data_format = {
                user_details: user_data_insert,
                email: iterator.email,
                user_id: iterator.user_id,
                password: key,
                "password-confirm": key,
                referrer: '0.0.0.0',
                userLang: "en-US"
            }
            insert_nodebb_array.push(nodebb_insert_data_format);
        }
        if(insert_nodebb_array.length > 0){
            for (const iterator of insert_nodebb_array) {
                // var nodebbresult = await role_service.nodebbregistration(iterator);
                var nodebbresult = await nodebbregistration_migration(iterator,null);
                //NodeBB on/off Feature
                if (nodebbresult!=false){
                    if(nodebbresult.uid != undefined){
                        iterator.user_details.nodebb_response = {"uid" : nodebbresult.uid,"referrer" : nodebbresult.referrer}
                        nodebb_user_data.push(iterator.user_details);
                    }else{
                        nodebb_user_data.push(iterator.user_details);
                    }
                }else{
                    nodebb_user_data.push(iterator.user_details);
                }
            }
        }

        if (insert_user_data.length > 0) {
            var insert_user = {
                database: 'user',
                model: 'users_v2',
                docType: 0,
                query: nodebb_user_data
            }
           await invoke.makeHttpCall("post", "insertMany", insert_user);
                // process.env["NODE_TLS_REJECT_UNAUTHORIZED"] = 0;
                for (const iterator of email_array) {
                    await role_service.sendemailtoadmin(iterator);   
                }
                console.log("success")
                return true;
        } else {
            console.log("failure")
            return false;
        }
    } catch (error) {
        console.log(error,"error")
        return error;
    }
};

// let nodebbregistration = async (data) => {
//     try {
//         ////NodeBB Migration - On/off feature is configured
//         var get_nodebb_config = {
//             database: 'user',
//             model: 'nodebb_configuration',
//             docType: 0,
//             query: {is_active : true}
//         }
//         let config_response = await invoke.makeHttpCall("post", "readData", get_nodebb_config);
//         ////
//         if (config_response && config_response.data && config_response.data.nodebb_config===true){
//             let cookieJar = new tough.CookieJar();
//             let instance = await axios.create({
//             jar:cookieJar,
//             withCredentials: true,
//             // httpsAgent: new http.Agent({ rejectUnauthorized: false, requestCert: true, keepAlive: true})
//             });
//             var get_email_registers = {
//                 database: 'user',
//                 model: 'users_v2',
//                 docType: 0,
//                 query: { user_id: data.user_id }
//             }
//             let email_response = await invoke.makeHttpCall("post", "readData", get_email_registers);
//             data.email = email_response.data.emailObject.email;
//             data.referrer = data.created_by_ip;
//             var nodebb_insert_data_format = {
//                 email: data.email,
//                 username: data.user_id,
//                 password: data.password,
//                 "password-confirm": data.password,
//                 referrer: data.referrer,
//                 userLang: "en-US"
//             }
//             let res = await instance.get(process.env.NODEBB_URL+'/api/config');
//             instance.defaults.headers['x-csrf-token'] = res.data.csrf_token;
//             instance.defaults.headers['X-Requested-With'] = "XMLHttpRequest";
//             instance.defaults.headers['Content-Type'] = "application/x-www-form-urlencoded; charset=UTF-8";
//             instance.defaults.headers['Accept'] = "*/*";
//             instance.defaults.headers['Connection'] = "keep-alive";
//             instance.defaults.headers['Accept-Encoding'] = "gzip, deflate, br";
//             const toUrlEncoded = obj => Object.keys(obj).map(k => encodeURIComponent(k) + '=' + encodeURIComponent(obj[k])).join('&');
//             nodebb_insert_data_format = toUrlEncoded(nodebb_insert_data_format);
//             var nodebb_register_call = await instance.post(process.env.NODEBB_URL + "/register", nodebb_insert_data_format);
//             var response = nodebb_register_call.data;
//             return response
//         }else{
//             return false
//         }

//     } catch (error) {
//         return error
//     }
// };

let nodebbregistration_migration = async (data,userObj) => {
    try {
        ////NodeBB Migration - On/off feature is configured
        var get_nodebb_config = {
            database: 'user',
            model: 'nodebb_configuration',
            docType: 0,
            query: {is_active : true}
        }
        let config_response = await invoke.makeHttpCall("post", "readData", get_nodebb_config);
        ////
        if (config_response && config_response.data && config_response.data.nodebb_config===true){
            var postdata = {
                docType: 1,
                database: 'user',
                model: "objects",
                query: {"_key" : "global"}
            };
            let readata = await invoke.makeHttpCall("post", "readData", postdata);
            var local_id = parseInt(readata.data[0].nextUid)+1
            var string_id = local_id.toString();
            let timestamp = new Date().valueOf();
            ///////////////////////////
            if(userObj!=null){
                data.email = userObj.emailObject.email
            }
            ///////////////////////////
            const salt = bcrypt.genSaltSync();
            const hashedPassword = bcrypt.hashSync(data.password, salt);
            let registrationArray = [{
                "_key" : "user:"+local_id,
                "banned" : 0,
                "birthday" : "",
                "email" : data.email,
                "fullname" : "",
                "joindate" : timestamp,
                "lastonline" : timestamp,
                "lastposttime" : 0,
                "location" : "",
                "picture" : "",
                "postcount" : 0,
                "profileviews" : 0,
                "reputation" : 0,
                "signature" : "",
                "status" : "online",
                "topiccount" : 0,
                "uid" : local_id,
                "uploadedpicture" : "",
                "username" : data.user_id,
                "userslug" : data.user_id,
                "website" : "",
                "passwordExpiry" : 0,
                "password" : hashedPassword
            },
            {
                "_key" : "username:uid",
                "value" : data.user_id,
                "score" : local_id
            },
            {
                "_key" : "users:joindate",
                "value" : string_id,
                "score" : timestamp
            },
            {
                "_key" : "users:online",
                "value" : string_id,
                "score" : timestamp
            },
            {
                "_key" : "users:notvalidated",
                "value" : string_id,
                "score" : timestamp
            },
            {
                "_key" : "userslug:uid",
                "value" : data.user_id,
                "score" : local_id
            },
            {
                "_key" : "username:sorted",
                "value" : data.user_id+":"+string_id,
                "score" : 0
            },
            {
                "_key" : "email:uid",
                "value" : data.email,
                "score" : local_id
            },
            {
                "_key" : "users:postcount",
                "value" : string_id,
                "score" : 0
            },
            {
                "_key" : "users:reputation",
                "value" : string_id,
                "score" : 0
            },
            {
                "_key" : "email:sorted",
                "value" : data.email+":"+string_id,
                "score" : 0
            },
            {
                "_key" : "group:registered-users:members",
                "value" : string_id,
                "score" : timestamp
            },
            {
                "_key" : "uid:"+local_id+":ip",
                "value" : "0.0.0.0",
                "score" : timestamp
            },
            {
                "_key" : "ip:0.0.0.0:uid",
                "value" : string_id,
                "score" : timestamp
            },
            {
                "_key" : "user:"+local_id+":settings",
                "userLang" : "en-US"
            }
            ]
            var  postdata1 = {
                docType: 1,
                database: 'user',
                model: "objects",
                query: registrationArray
            };
            let nobebbResponse = await invoke.makeHttpCall("post", "insertMany", postdata1);
            if(nobebbResponse && nobebbResponse.data && nobebbResponse.data.length>1){
                var postdata = {
                    docType: 1,
                    database: 'user',
                    model: "objects",
                    query: {
                        "filter": {"_key" : "global"},
                        "update": {"nextUid" : local_id,"userCount" : local_id}
                    }
                };
                let responsedata = await invoke.makeHttpCall("post", "insert", postdata);
                if(responsedata && responsedata.data){
                    return {uid: local_id, referrer : data.referrer || "0.0.0.0"}
                }else{
                    return false
                }
            }
        }else{
            return false
        }
    } catch (error) {
        return error
    }
};

let nodebb_check_mongo = async (data) => {
    try {
        var email_array = [];
        var username_array = [];
        for (const iterator of data) {
            email_array.push(iterator.email);
            username_array.push(iterator.mobile);
        }
        var get_email_registers = {
            database: 'user',
            model: 'users_v2',
            docType: 1,
            query: [{ $match: { "emailObject.email": { $in: email_array } } },
            {
                $lookup:{
                    from:"objects",
                    localField:"emailObject.email",
                    foreignField:"email",
                    as:"nodebb_email_details"
                }
            }]
        }
        let email_response = await invoke.makeHttpCall("post", "aggregateData", get_email_registers);
        if(email_response.data.length > 0){
            var mail_response = {
                type : "email",
                response : email_response.data
            }
            return mail_response
        }
        else{
            var get_username_registers = {
                database: 'user',
                model: 'users_v2',
                docType: 1,
                query: [{ $match: { username: { $in: username_array } } },
                {
                    $lookup:{
                        from:"objects",
                        localField:"username",
                        foreignField:"username",
                        as:"nodebb_email_details"
                    }
                }]
            }
            let username_response = await invoke.makeHttpCall("post", "aggregateData", get_username_registers);
            if(username_response.data.length > 0){
                var user_response = {
                    type : "username",
                    response : username_response.data
                }
                return user_response
            }
            else{
                return true
            }
        }
    } catch (error) {
        return error
    }
};

let portalregistration = async (data) => {
    try {
        var details_check = await check_input_details(data);
        if(details_check == true){
            var get_mapping_data = {
                database: 'user',
                model: 'user_group',
                docType: 0,
                query: { group_type : "default", is_active: true }
            }
            let getgrouprecord = await invoke.makeHttpCall("post", "readData", get_mapping_data);
            var user_id = otpGenerator.generate(6, { upperCase: false, specialChars: false });
            var key = data.password
            var salt = 'salt'
            var res = pbkdf2(key, salt, 1, 64);
            data.password = res.toString('hex')
            var user_data = {
                "is_admin": false,
                "is_active": true,
                "is_blocked": false,
                "is_profile_updated": true,
                "user_id": user_id,
                "username": data.username,
                "password": data.password,
                "title" : data.title,
                "created_by_ip": "",
                "reset_password": data.password,
                "created_on": new Date(),
                "hash_password" : data.hash_password
            }
            if(data.nodebb_response != undefined){
                user_data.nodebb_response = data.nodebb_response
            }
            var email_data = {
                "term_condition": true,
                "is_active": true,
                "full_name": data.fullname,
                "email": data.email,
                "user_id": user_id,
                "email_verify": {
                    "flag": false
                }
            }
            var mobile_data = {
                "otp": null,
                "is_active": true,
                "user_id": user_id,
                "mobile_number": data.mobile,
                "expire_at": moment(new Date()).add(12, 'hours')
            }
            var profile_data = {
                "languages_known": [""],
                "certificate": [""],
                "user_id": user_id,
                "profile_img": "",
                "year_of_birth": new Date(),
                "qualification" : [
                    {
                        "specification" : "",
                        "board_university" : "5ee2273cb91728d22376a5cf",
                        "discipline" : "NA",
                        "institute" : "",
                        "qualification" : "5e7dedc1dba4466d9704b3f2",
                        "year_of_passing" : "",
                        "percentage" : 0
                    }
                ],
                "social_media": [],
                "progress": "10",
                "gender": "0",
                "country": "5bd0597eb339b81c30d3e7f2",
                "state": "null",
                "city_town": "null",
                "about_you": "",
                "is_student_or_professional" : "student",
                "professional": {
                    "total_experience" : null,
                    "organization" : "",
                    "job_role" : ""
                },
                "payment": {
                    "pay_status": true,
                    "payment_mode": null,
                    "ref_no": null
                },
                "addressline1": "null",
                "addressline2": "null",
                "pincode": 0,
                "iAgree": true,
                "throughTPO": false,
                "college_name": "",
                "college_stream": "",
                "state_name": "",
                "district_name": "",
                "created_by_ip": "0.0.0.0",
                "created_on": new Date()
            }
            var group_data = {
                "admin": [],
                "group_id": [getgrouprecord.data.group_id],
                "group_name": getgrouprecord.data.group_name,
                "user_id": user_id,
                "created_on": new Date(),
                "updated_on": new Date(),
                "created_by": "admin"
            }
            var insert_user = {
                database: 'user',
                model: 'User',
                docType: 0,
                query: user_data
            }
            let user_response = invoke.makeHttpCall("post", "insert", insert_user);
            var insert_email_registers = {
                database: 'user',
                model: 'email_register',
                docType: 0,
                query: email_data
            }
            let email_response = invoke.makeHttpCall("post", "insert", insert_email_registers);
            var insert_mobile = {
                database: 'user',
                model: 'mobile_register',
                docType: 0,
                query: mobile_data
            }
            let mobile_response = invoke.makeHttpCall("post", "insert", insert_mobile);
            var insert_profile = {
                database: 'user',
                model: 'user_profile',
                docType: 0,
                query: profile_data
            }
            let profile_response = invoke.makeHttpCall("post", "insert", insert_profile);
            var insert_group = {
                database: 'user',
                model: 'user_group_mapping',
                docType: 0,
                query: group_data
            }
            let group_response = invoke.makeHttpCall("post", "insert", insert_group);
            let ParallelJobs = [await user_response, await email_response, await mobile_response, await profile_response, await group_response];
            var response = {
                status : true,
                response : user_id,
                data: ParallelJobs
            };
            return response;
        }
        else{
            return details_check;
        }
    } catch (error) {
        return error;
    }
};

let check_input_details = async (data) => {
    try {
        var get_user = {
            database: 'user',
            model: 'User',
            docType: 0,
            query: { username: data.username, is_active : true }
        }
        let user_response = await invoke.makeHttpCall("post", "readData", get_user);
        if(user_response.data != ""){
            return "username already exists"
        }
        else{
            var get_email = {
                database: 'user',
                model: 'email_register',
                docType: 0,
                query: { email: data.email, is_active : true }
            }
            let email_response = await invoke.makeHttpCall("post", "readData", get_email); 
            if(email_response.data != ""){
                return "email already exists"
            }
            // else{
            //     var get_mobile = {
            //         database: 'user',
            //         model: 'mobile_register',
            //         docType: 0,
            //         query: { mobile_number: data.mobile, is_active : true }
            //     }
            //     let mobile_response = await invoke.makeHttpCall("post", "readData", get_mobile); 
            //     if(mobile_response.data != ""){
            //         return "mobile number already exists"
            //     }
                else{
                    return true
                }
            // }
        }
    } catch (error) {
        return error
    }
};

// This API is not used
// let nodebb_registration = async (data) => {
//     try {
//         let cookieJar = new tough.CookieJar();
//         let instance = await axios.create({
//           jar:cookieJar,
//           withCredentials: true,
//           // httpsAgent: new http.Agent({ rejectUnauthorized: false, requestCert: true, keepAlive: true})
//         });
//         var nodebb_insert_data_format = {
//             email: data.email,
//             username: data.username,
//             password: data.password,
//             "password-confirm": data.password,
//             referrer: '0.0.0.0',
//             userLang: "en-US"
//         }
//         let res = await instance.get(process.env.NODEBB_URL+'/api/config');
//         instance.defaults.headers['x-csrf-token'] = res.data.csrf_token;
//         instance.defaults.headers['X-Requested-With'] = "XMLHttpRequest";
//         instance.defaults.headers['Content-Type'] = "application/x-www-form-urlencoded; charset=UTF-8";
//         instance.defaults.headers['Accept'] = "*/*";
//         instance.defaults.headers['Connection'] = "keep-alive";
//         instance.defaults.headers['Accept-Encoding'] = "gzip, deflate, br";
//         const toUrlEncoded = obj => Object.keys(obj).map(k => encodeURIComponent(k) + '=' + encodeURIComponent(obj[k])).join('&');
//         nodebb_insert_data_format = toUrlEncoded(nodebb_insert_data_format);
//         var nodebb_register_call = await instance.post(process.env.NODEBB_URL + "/register", nodebb_insert_data_format);
//         var response = {status : true, response : nodebb_register_call.data};
//         return response
//     } catch (error) {
//         return error
//     }
// };

let check_exist_data = async (data) => {
    try {
        var username_arr = [];
        var email_arr = [];
        var existing_array = [];
        var report_array = [];
        var failure_array = [];
        var success_array = [];
        var insert_arr = [];
        var mydate  = new Date();        
        var local = moment(mydate).tz("Asia/Kolkata");
        local = local.format("YYYY-MM-DD HH:mm:ss")
        for (const iterator of data) {            
            iterator.username = iterator.username.toLowerCase();
            iterator.username = iterator.username.trim();
            iterator.email = iterator.email.trim();
            iterator.mobile = iterator.mobile.trim();
            iterator.password = iterator.password.trim();
            username_arr.push(iterator.username);
            var check_mobileno_pattern = false;
            if(!_.isEmpty(iterator.mobile) && iterator.mobile && 
            iterator.mobile != undefined && iterator.mobile != "" && iterator.mobile != null){
                check_mobileno_pattern = /^\d{10}$/.test(iterator.mobile);
            }
            // else{
            //     check_mobileno_pattern = true; // user story 63634 mobile no mandatory
            // }
            if (iterator.Group == undefined || iterator.Group == "") {
                iterator.Group = "default"
            }
            if(iterator.fullname == "") {
                failure_array.push(iterator);
                const report1 = {
                    fullname: iterator.fullname,
                    email: iterator.email,
                    mobile: iterator.mobile,
                    username: iterator.username,
                    password: iterator.password,
                    status: "Failed - Invalid Fullname",
                    created_on: local,
                    // updated_on: moment().format('LLLL'),
                    created_by: iterator.admin_name?iterator.admin_name:"admin"
                }
                report_array.push(report1);
             }else if (check_mobileno_pattern == false) {
                failure_array.push(iterator);
                const report = {
                    fullname: iterator.fullname,
                    email: iterator.email,
                    mobile: iterator.mobile,
                    username: iterator.username,
                    password: iterator.password,
                    status: "Failed - Invalid Mobile number",
                    created_on: local,
                    // updated_on: moment().format('LLLL'),
                    created_by: iterator.admin_name?iterator.admin_name:"admin"
                }
                report_array.push(report);
            }
            else {
                var check_email_pattern = validator.validate(iterator.email);
                if (check_email_pattern == false) {
                    failure_array.push(iterator);
                    const report = {
                        fullname: iterator.fullname,
                        email: iterator.email,
                        mobile: iterator.mobile,
                        username: iterator.username,
                        password: iterator.password,
                        status: "Failed - Invalid email id pattern",
                        created_on: local,
                        // updated_on: moment().format('LLLL'),
                        created_by: iterator.admin_name?iterator.admin_name:"admin"
                    }
                    report_array.push(report);
                }
                else {
                    if (iterator.password.length >= 8 && iterator.password.length <= 20) {
                        var check_password_pattern = /^(?=.*?[A-Z])(?=.*?[a-z])(?=.*?[0-9])(?=.*?[#?!@$%^&*-])(?=.*?^[A-Za-z0-9!<>?/{}\|+-_=@#%$^*()]*$)/.test(iterator.password);
                        if (check_password_pattern == false) {
                            failure_array.push(iterator);
                            const report = {
                                fullname: iterator.fullname,
                                email: iterator.email,
                                mobile: iterator.mobile,
                                username: iterator.username,
                                password: iterator.password,
                                status: "Failed - Invalid password pattern",
                                created_on: local,
                                // updated_on: moment().format('LLLL'),
                                created_by: iterator.admin_name?iterator.admin_name:"admin"
                            }
                            report_array.push(report);
                        } else {
                            const successreport = {
                                "fullname" : iterator.fullname.trim(),
                                "title" : iterator.title,
                                "mobile" : iterator.mobile,
                                "username" : iterator.username,
                                "password" : iterator.password,
                                "email" : iterator.email,
                                "Group" : iterator.Group
                            }
                            success_array.push(successreport);
                            email_arr.push(iterator.email);
                        }
                    } else {
                        failure_array.push(iterator);
                        const report = {
                            fullname: iterator.fullname,
                            email: iterator.email,
                            mobile: iterator.mobile,
                            username: iterator.username,
                            password: iterator.password,
                            status: "Failed - Invalid password length, length should be minimum of 8 and maximum of 20",
                            created_on: local,
                            // updated_on: moment().format('LLLL'),
                            created_by: iterator.admin_name?iterator.admin_name:"admin"
                        }
                        report_array.push(report);
                    }
                }
            }
        }
        var get_user_registers = {
            database: 'user',
            model: 'users_v2',
            docType: 1,
            query: [
                {$match:{$or:[
                    {"username" :{$in:username_arr}},
                    {"emailObject.email":{$in:email_arr}}
                    ]}},
                {$group:{
                    _id:"",
                    userdtl:{$addToSet:{
                        username:"$username",
                        email:"$emailObject.email"                
                        }}
                    }},
                    {$project:{
                        _id:0,
                        userdtl:1
                    }} 
                ]
        }
        let user_response = await invoke.makeHttpCall("post", "aggregateData", get_user_registers);        
        var get_nodebb_data = {
            database: 'user',
            model: 'objects',
            docType: 1,
            query: { email: { $in: username_arr }}
        }
        let nodebb_response = await invoke.makeHttpCall("post", "readData", get_nodebb_data);

        var dif = [];
        var check_username,check_email,bb_check_email,bb_check_userName;
        success_array.map(function(myObj) {
            let array = data.filter(x => x.username == myObj.username && x.email == myObj.email);
            if(array && array.length) dif.push(...array)
        });

        for (const iterator of dif) {
            if (user_response.data.length > 0) {
                 check_username = _.find(user_response.data[0].userdtl, { username: iterator.username })
                 check_email = _.find(user_response.data[0].userdtl, { email: iterator.email });
                 bb_check_email = _.find(nodebb_response.data, { email: iterator.email });
                 bb_check_userName = _.find(nodebb_response.data, { username: iterator.username })
            }
                var cur_status;
                if (check_email && !_.isEmpty(check_email.email)) {
                    cur_status = "Failed - Email already exists";
                }else if(check_username && !_.isEmpty(check_username.username)){
                    cur_status = "Failed - Username already exists";
                }else if(!_.isEmpty(bb_check_email)){
                    cur_status = "Failed - Email already exists (NodeBB)";
                }else if(!_.isEmpty(bb_check_userName)){
                    cur_status = "Failed - Username already exists (NodeBB)";
                }else{
                    cur_status = "success - successfully verified and Email Sent";
                }                    
                    const report = {
                        fullname: iterator.fullname,
                        email: iterator.email,
                        mobile: iterator.mobile,
                        username: iterator.username,
                        password: iterator.password,
                        status: cur_status,
                        created_on: local,
                        // updated_on: moment().format('LLLL'),
                        created_by: iterator.admin_name?iterator.admin_name:"admin"
                    }
                    if(cur_status != "success - successfully verified and Email Sent"){
                        existing_array.push(check_username);
                    }
                    if(!report_array || !report_array.length || !report_array.filter(x => x == report).length)report_array.push(report);
                // }
            }
            for (const iterator of dif) {
                var check_username1,check_email1,bb_check_email1,bb_check_userName1;
                if (user_response.data.length > 0) {
                 check_username1 = _.find(user_response.data[0].userdtl, { username: iterator.username })
                 check_email1 = _.find(user_response.data[0].userdtl, { email: iterator.email });
                 bb_check_email1 = _.find(nodebb_response.data, { email: iterator.email });
                 bb_check_userName1 = _.find(nodebb_response.data, { username: iterator.username })
                }
                if (check_email1 == undefined && check_username1 == undefined && bb_check_email1 == undefined && bb_check_userName1 == undefined) {
                    insert_arr.push(iterator)
                }
            } 
        var return_report = {
            success_records: insert_arr,
            failure_records: failure_array,
            existing_records: existing_array,
            report_records: report_array,
            created_on: new Date(),
            updated_on: new Date(),
            created_by: data[0].admin_name?data[0].admin_name:"admin"
        }
        return return_report
    } catch (error) {
        console.log(error,"chck exist data")
        return error
    }
};
let getTitleData=async(params)=>{
    try{
        var readdata = {
            database: 'user',
            model: 'user_mstr_data',
            docType: 0,
            query: {
                _id: params.title_id
            }
        };
        let response_data = await invoke.makeHttpCall("post", "readData", readdata);
        if(response_data&&response_data.data!=""){
            return {success:true,message:response_data.data}
        }
    }catch(error){
        return {success:false,message:error}
    }
};

let check_portal_data=async(data)=>{
    try{
        var get_username_registers = {
            database: 'user',
            model: 'User',
            docType: 0,
            query: { username: data.username, is_active: true }
        }
        let user_response = await invoke.makeHttpCall("post", "readData", get_username_registers);
        if(user_response.data != ""){
            return "Username already exists"
        }
        else{
            var get_email_registers = {
                database: 'user',
                model: 'email_register',
                docType: 0,
                query: { email: data.email, is_active: true }
            }
            let email_response = await invoke.makeHttpCall("post", "readData", get_email_registers);
            if(email_response.data != ""){
                return "Email already exists"
            }
            // else{
            //     var get_mobile_registers = {
            //         database: 'user',
            //         model: 'mobile_register',
            //         docType: 0,
            //         query: { mobile_number: data.mobile, is_active: true }
            //     }
            //     let mobile_response = await invoke.makeHttpCall("post", "readData", get_mobile_registers);
            //     if(mobile_response.data != ""){
            //         return "Mobile already exists"
            //     }
                else{
                    return true
                    // var get_nodebb_data = {
                    //     database: 'user',
                    //     model: 'objects',
                    //     docType: 1,
                    //     query: { _key: { $regex: "user:" } }
                    // }
                    // let nodebb_response = await invoke.makeHttpCall("post", "readData", get_nodebb_data);
                    //     var check_nodebb_username = _.find(nodebb_response.data, {username : data.username})
                    //     if(check_nodebb_username != undefined){
                    //         return "Username already exists"
                    //     }
                    //     else{
                    //         var check_nodebb_email = _.find(nodebb_response.data, {email : data.email})
                    //         if(check_nodebb_email != undefined){
                    //             return "Email already exists"
                    //         }
                    //         else{
                    //             var check_nodebb_mobile = _.find(nodebb_response.data, {mobile : data.mobile})
                    //             if(check_nodebb_mobile != undefined){
                    //                 return "Mobile already exists"
                    //             }
                    //             else{
                    //                 return true
                    //             } 
                    //         } 
                    //     }
                // } 
            }
        }
    }catch(error){
        return {success:false,message:error}
    }
};

let storehashpassword = async (data) => {
    try {
        var key = data.password
        var salt = 'salt'
        var res = pbkdf2(key, salt, 1, 64);
        data.password = res.toString('hex')
        var updatehashpassword = {
            database: 'user',
            model: 'users_v2',
            docType: 1,
            query: {
                "filter": { "user_id": data.user_id },
                "update": { "hash_password": data.hashedpassword, password: data.password, reset_password : data.password }
            }
        }
        let updatedata = await invoke.makeHttpCall("post", "insert", updatehashpassword);
        if (updatedata.data._id != undefined) {
            return updatedata.data
        } else {
            return "Error in updating password"
        }
    } catch (error) {
        return { success: false, message: error }
    }
};

let registerinportal = async (data) => {
    try {
        var get_email_registers = {
            database: 'user',
            model: 'users_v2',
            docType: 0,
            query: { user_id: data.user_id }
        }
        let email_response = await invoke.makeHttpCall("post", "readData", get_email_registers);
        if(data.emailObject.email == undefined){
            data.email = email_response.data.emailObject.email;
        }
        data.mobile = email_response.data.mobileObject.mobile_no ? email_response.data.mobileObject.mobile_no : "";
        var portal_input_format = {
            "mails": data.email,
            "title": email_response.data.title_id,
            "field_full_name": email_response.data.full_name,
            "field_mobile_no": data.mobile,
            "field_passwd": data.password,
            "field_iggnite_user_id": data.user_id
        }
        var call_portal = await invoke.portal_call("post", "user_create_progm", portal_input_format);
        if(call_portal.data.status && call_portal.data.status == "User Created Successfully"){
            return true
        }
        else{
            return call_portal
        }
    } catch (error) {
        return { success: false, message: error }
    }
};

let resetpasswordinportal = async (data) => {
    try {
        var reset_password_in_portal = await invoke.portal_call("post", "user_passwd_reset", data)
        if(reset_password_in_portal.data.status == "Password reset successfully"){
            logger.info({ success: true, message: {"user_id": data.ignite_userid,"hash_password": reset_password_in_portal.data['hash password']},action:"change password req" });
            var updatehashpassword = {
                database: 'user',
                model: 'users_v2',
                docType: 1,
                query: {
                    "filter": { "user_id": data.ignite_userid },
                    "update": { "hash_password": reset_password_in_portal.data['hash password']}
                }
            }
            let updatedata = await invoke.makeHttpCall("post", "insert", updatehashpassword);
            if (updatedata.data._id != undefined) {
                return reset_password_in_portal.data
            }
            else {
                return updatedata
            }
        }
    } catch (error) {
        return { success: false, message: error }
    }
};

let checkNotificationStatus=async(params, type)=>{
    try {
        let responsedata = await invoke.NotifyCall("post", type, params);
        // if (type && type === 'forgotusernameemail'){
        //     responsedata = await invoke.NotifyCall("post", "forgotusernameemail", params);
        // } else if (type && type === 'forgotpasswordemail'){
        //     responsedata = await invoke.NotifyCall("post", "forgotpasswordemail", params);
        // } else if (type && type === 'registrationEmail'){
        //     responsedata = await invoke.NotifyCall("post", "registrationEmail", params);
        // } else if (type && type === 'profileUpdateEmail'){
        //     responsedata = await invoke.NotifyCall("post", "profileUpdateEmail", params);
        // } else if (type && type === 'asktoResubmitEmail'){
        //     responsedata = await invoke.NotifyCall("post", "asktoResubmitEmail", params);
        // } else if (type && type === 'updateEmail') {
        //     responsedata = await invoke.NotifyCall("post", "updateEmail", params);
        // } else if (type && type === 'insertNotifications') {
        //     responsedata = await invoke.NotifyCall("post", "insertNotifications", params);
        // } else if (type && type === 'sendBulkEnrollEmail') {
        //     responsedata = await invoke.NotifyCall("post", "sendBulkEnrollEmail", params);
        // } else if (type && type === 'sendClaimCourseEmail') {
        //     responsedata = await invoke.NotifyCall("post", type, params);
        // }
        
        if (responsedata && responsedata.data) {
            return { success: true, message: responsedata.data }
        } else {
            return { success: false, message: 'Error in Email.' }
        }
    } catch (error) {
        if(error && error.code=='ECONNREFUSED'){
          return {success:false,message:msg[0].MSG000,status:msg[0].status}
        } else {
            return error
        }   
    }
  }

  let getOrganizationDetails=async(params)=>{
    try {

        var postdata = {
            database:'user',
            model: 'user_group',
            docType: 1,
            query:  {group_id : params}
        };

        let getUserRecord = await invoke.makeHttpCall("post", "readData", postdata);
        // console.log(getUserRecord)
        if(getUserRecord && getUserRecord.data.length > 0 && getUserRecord.data[0].group_type == "new" &&        
        getUserRecord.data[0].parent_group_id != 'null'){
            params = getUserRecord.data[0].parent_group_id
        }else{
            params = params   
        }
         
        var getOrgDetails = {
            database: 'user',
            model: 'organization',
            docType: 1,
            query: [
                { $match : { "type" : "organization" } },
                { $match : { "group_details.group_id" : params } },
                {
                    $lookup: {
                      from: "users_v2",
                      localField: "admin_details.admin_email",
                      foreignField: "emailObject.email",
                      as: "org_details"
                    }
                  },
                  { $unwind: "$org_details" },
                  { $project: { isUserActive:1, isTesting:1, organization_name : 1, organization_id : 1, admin_details : 1, org_details : 1, type : 1, org_type : 1 } }
            ]
        };
        let orgData = await invoke.makeHttpCall("post", "aggregateData", getOrgDetails);
        if (orgData && orgData.data && orgData.data.length > 0) {
            return { success: true, message: orgData.data }
        } else {
            return { success: false }
        }
    } catch (error) {
        if(error && error.code=='ECONNREFUSED'){
          return {success:false,message:msg[0].MSG000,status:msg[0].status}
        } else {
            return error
        }   
    }
  }

  let getUserDetails = async(params) => {
    try {
        const userDetails = {
            database: 'user',
            model: 'users_v2',
            docType: 1,
            query: [
                { $match : { "user_id" : params } },
                { $project: { full_name : 1, email : "$emailObject.email" } }
            ]
        };

        let userData = await invoke.makeHttpCall("post", "aggregateData", userDetails);
        
        if (userData && userData.data) {
            return { success: true, message: userData.data }
        } else {
            return { success: false }
        }
    } catch (error) {
        if(error && error.code=='ECONNREFUSED'){
          return {success:false,message:msg[0].MSG000,status:msg[0].status}
        } else {
            return error
        }   
    }
  }

  let getBulkOrganizationDetails=async(params)=>{
    try {

        for (const iterator of params) {
            
        var getOrgDetails = {
            database: 'user',
            model: 'organization',
            docType: 1,
            query: [
                { $match : { "type" : "organization" } },
                { $match : { "group_details.group_id" : iterator.group_id } },
                {
                    $lookup: {
                      from: "users_v2",
                      localField: "admin_details.admin_email",
                      foreignField: "emailObject.email",
                      as: "org_details"
                    }
                  },
                  { $unwind: "$org_details" },
                  { $project: { organization_name : 1, organization_id : 1, admin_details : 1, org_details : 1 } }
            ]
        };

        let orgData = await invoke.makeHttpCall("post", "aggregateData", getOrgDetails);
        
        if (orgData && orgData.data && orgData.data.length > 0) {
            iterator.userID = orgData.data[0].org_details.user_id
            iterator.org_email = orgData.data[0].admin_details.admin_email
            iterator.org_username = orgData.data[0].admin_details.admin_username
        }
    }
    return params

    } catch (error) {
        if(error && error.code=='ECONNREFUSED'){
          return {success:false,message:msg[0].MSG000,status:msg[0].status}
        } else {
            return error
        }   
    }
  }

let bulkuserportalsync = async (data) => {
    try {
        var temp_array = [];
        for (const bulk_iterator of data) {
          var  temp_json = {
            mails: bulk_iterator.email,
            title: bulk_iterator.title,
            field_full_name: bulk_iterator.fullname,
            field_mobile_no: bulk_iterator.mobile,
            field_passwd: bulk_iterator.password,
            field_iggnite_user_id: bulk_iterator.user_id
            }
            temp_array.push(temp_json) ;
        }
        logger.info({ success: true, message: temp_array,action:"bulk_user_create_progm" });
        var call_portal = await invoke.portal_call("post", "bulk_user_create_progm", temp_array);
        if(call_portal.data != undefined){
            console.log(call_portal.data.success)
            if(call_portal.data.success.length > 0){
                for (const iterator of call_portal.data.success) {
                    var updatehashpassword = {
                        database: 'user',
                        model: 'users_v2',
                        docType: 1,
                        query: {
                            "filter": { "username": iterator.email },
                            "update": { "hash_password": iterator.hashpassword}
                        }
                    }
                    await invoke.makeHttpCall("post", "insert", updatehashpassword);
                }
            }
            logger.info({ success: true, message: call_portal.data,action:"portal response" });
            return call_portal.data;
        } else {
            return call_portal;
        } 
    } catch (error) {
        if (error && error.code == 'ECONNREFUSED') {
            return { success: false, message: msg[0].MSG000, status: msg[0].status }
        } else {
            return error
        }
    }
}
//expire timer
let expiretimer=async(params)=>{
    try {
        var postdata = {
            database:'user',
            model: 'users_v2',
            docType: 1,
            query: {
                user_id: params.user_id,
                "forgotpassword.timer": { $gte: moment(new Date()) }
            }
          };
        
          let getUserRecord = await invoke.makeHttpCall("post", "readData", postdata);
          if(getUserRecord && getUserRecord.data){
            return {success:true,message: getUserRecord.data}
          }else{
            return {success:false,message: getUserRecord.data}
          }
    } catch (error) {
        if(error && error.code=='ECONNREFUSED'){
            return {success:false,message:msg[0].MSG000,status:msg[0].status}
        }
        else{
            return error
        }
    }
}

let getuserRecordbasedonSecretKey = async (params) => {
    try {
        var postdata = {
            database: 'user',
            model: 'users_v2',
            docType: 1,
            query: {userSecretkey : params.userSecretkey}
        };
        let readData = await invoke.makeHttpCall("post", "readData", postdata);
        if (readData && readData.data) {
            return { success: true, message: readData.data }
        } else {
            return { success: false, message: 'Error while fetching details!' }
        }
        
    } catch (error) {
        return false
    }
}

let checkEmailAgainstSecretkey = async (params) => {
    try {
        var postdata = {
            database: 'user',
            model: 'users_v2',
            docType: 1,
            query: {"emailObject.email":params.username,userSecretkey : params.userSecretkey}
        };
        let readData = await invoke.makeHttpCall("post", "readData", postdata);
        if (readData && readData.data.length > 0) {
            return { success: true, message: readData.data }
        } else {
            return { success: false, message: 'Error while fetching details!' }
        }
        
    } catch (error) {
        return false
    }
}
//
let expiretimerDay=async(params)=>{
    try {
        var postdata = {
            database:'user',
            model: 'users_v2',
            docType: 1,
            query: {
                user_id: params.user_id,
                "forgotpassword.expire_forgot_time": { $gte: moment(new Date()) }
            }
          };
        
          let getUserRecord = await invoke.makeHttpCall("post", "readData", postdata);
          if(getUserRecord && getUserRecord.data){
            return {success:true,message: getUserRecord.data}
          }else{
            return {success:false,message: getUserRecord.data}
          }
    } catch (error) {
        if(error && error.code=='ECONNREFUSED'){
            return {success:false,message:msg[0].MSG000,status:msg[0].status}
        }
        else{
            return error
        }
    }
}

// get hierarchy level group and map organization and get CollegeNaeme
let gethierarchyCollegeName = async(params, parentgroupid)=> {
    try {
        let postdata;
        let dataType;
        if (parentgroupid!=null){
            dataType = "readData"
            postdata = {
                database:'user',
                model: 'user_group',
                docType: 1,
                query:  {group_id : parentgroupid}
            };
        }else{
            dataType = "aggregateData"
            postdata = {
                database:'user',
                model: 'users_v2',
                docType: 1,
                query:  [
                    {$match : {user_id : params}},
                    {$unwind : "$group_mapping.group_id"},
                    {
                        $lookup: {
                            from: "user_group",
                            localField: "group_mapping.group_id",
                            foreignField: "group_id",
                            as: "grpDetails"
                        }
                    },
                    {$project : {grpDetails  : 1}}
                ]
            };
        }
        let getUserRecord = await invoke.makeHttpCall("post", dataType, postdata);
        if(getUserRecord && getUserRecord.data){
            return {success:true,message: getUserRecord.data}
        }else{
            return {success:false,message: getUserRecord.data}
        }
    } catch (error) {
        if(error && error.code=='ECONNREFUSED'){
            return {success:false,message:msg[0].MSG000,status:msg[0].status}
        }
        else{
            return error
        }
    }
}

let getCollegeName = async(params)=> {
    try {
        var postdata = {
            database:'user',
            model: 'organization',
            docType: 1,
            query: {"group_details.group_id":params,"type" : "organization"}
          };
          let getUserRecord = await invoke.makeHttpCall("post", "readData", postdata);
          if(getUserRecord && getUserRecord.data){
            return {success:true,message: getUserRecord.data}
          }else{
            return {success:false,message: getUserRecord.data}
          }
    } catch (error) {
        if(error && error.code=='ECONNREFUSED'){
            return {success:false,message:msg[0].MSG000,status:msg[0].status}
        }
        else{
            return error
        }
    }
}

let getOrgType = async(params)=>{
    try{
        let readuserRecord;
        let getgroupNew = {
            database: 'user',
            model: 'users_v2',
            docType: 1,
            query: [
                { $match: { "user_id": params } }
                ,{ $lookup: { from: "user_group", localField: "group_mapping.group_id", foreignField: "group_id", as : "groupDet"}}
                ,{ $unwind: { path: "$groupDet", preserveNullAndEmptyArrays: true }}
                ]
        };
        readuserRecord = await invoke.makeHttpCall("post", "aggregateData", getgroupNew);
                 var groupOrgType = readuserRecord.data[0].groupDet.org_type
        if(typeof groupOrgType === 'undefined' || groupOrgType === ''){
        let queryOrgType = {
            database: 'user',
            model: 'users_v2',
            docType: 1,
            query: [{ $match: { "user_id": params } },
            {
            $lookup: {
                from: "organization",
                localField: "group_mapping.group_id",
                foreignField: "group_details.group_id",
                as: "orgDetail"
            }
            }
            , { $unwind: { path: "$orgDetail", preserveNullAndEmptyArrays: true } }
            , { $match: { "orgDetail.type": { $in: ["organization"] } } }
            ]
        };
        readuserRecord = await invoke.makeHttpCall("post", "aggregateData", queryOrgType);
        console.log("groupOrgType1->",readuserRecord.data[0].orgDetail.org_type)
        if (readuserRecord && readuserRecord.data && readuserRecord.data.length>0){
            return {success:true,message:readuserRecord.data[0].orgDetail.org_type}
        }
    }else{
        return { success: true, message: groupOrgType }
    }
    } catch (error) {
        if(error && error.code=='ECONNREFUSED'){
            return {success:false,message:msg[0].MSG000,status:msg[0].status}
        }
        else{
            return error
        }
    }
}

let TFAresetlink=async(data)=>{
    try {
        var postdata = {
            database:'user',
            model: 'users_v2',
            docType: 1,
            query: {
                "filter" : { "username": params.user_name },
                "update" : {
                "TFAreset":{ 
                    "email_verified": false,
                    "created_at": moment(new Date()),
                    "expire_at": moment(new Date()).add(5,'minutes'),
                    "noOfTimes": 1,
                    "inADay": 1,
                    "noOfHit": 1,
                    "timer": moment(new Date()).add(1,'minutes'),
                    "expire_time": moment(new Date()).add(5,'minutes')
                }
            }
            }
          };
        
          let responsedata = await invoke.makeHttpCall("post", "insert", postdata);
          if(responsedata && responsedata.data){
            return {success:true,message: responsedata.data}
          }else{
            return false
          }
    } catch (error) {
        if(error && error.code=='ECONNREFUSED'){
            return {success:false,message:msg[0].MSG000,status:msg[0].status}
        } else{
            return error
        }     
    }
}

let TFAexpiretimer=async(params)=>{
    try {
        var postdata = {
            database:'user',
            model: 'users_v2',
            docType: 1,
            query: {
                username: params.user_name,
                "TFAreset.timer": { $gte: moment(new Date()) }
            }
          };
        
          let getUserRecord = await invoke.makeHttpCall("post", "readData", postdata);
          if(getUserRecord && getUserRecord.data){
            return {success:true,message: getUserRecord.data}
          }else{
            return {success:false,message: getUserRecord.data}
          }
    } catch (error) {
        if(error && error.code=='ECONNREFUSED'){
            return {success:false,message:msg[0].MSG000,status:msg[0].status}
        }
        else{
            return error
        }
    }
}

let updateTFAlink=async(params,timer,newNoOfTimes)=>{
    try {
               
        params.created_at = moment(new Date());
        params.inADay=1;
        params.expire_at = moment(new Date()).add(5,'minutes');
           
            params.noOfTimes=newNoOfTimes.value;
            params.noOfHit=newNoOfTimes.value;
            params.timer = moment(new Date()).add(1,'minutes');  
            params.expire_time= moment(new Date()).add(5,'minutes'); 
        var postdata = {
            database:'user',
            model: 'users_v2',
            docType: 1,
            query: {
                "filter" : { "username": params.user_name },
                "update" : {
                "TFAreset":{
                    "email_verified": false,
                    "created_at": params.created_at,
                    "expire_at": params.expire_at,
                    "noOfTimes": params.noOfTimes,
                    "inADay": params.inADay,
                    "noOfHit": params.noOfHit,
                    "timer": params.timer,
                    "expire_time": params.expire_time
                }
            }
            }
          };        
        
          let responsedata = await invoke.makeHttpCall("post", "insert", postdata);
          if(responsedata && responsedata.data){
            return {success:true,message: responsedata.data}
          }else{
            return false
          }
          
    } catch (error) {
       return error
    }
}

let TFAexpiretimerDay=async(params)=>{
    try {
        var check_date = moment(new Date()).toISOString();
        var postdata = {
            database:'user',
            model: 'users_v2',
            docType: 1,
            query: 
            [{$match:{'username':params.user_name,'TFAreset.email_verified':false}},
            { $addFields: { login_detail1: { $toString: "$TFAreset.expire_time" } } },
            {$match:{"login_detail1":{$gte:check_date}}}
           ]
          };
        
          let getUserRecord = await invoke.makeHttpCall("post", "aggregateData", postdata);
          if(getUserRecord && getUserRecord.data){
            return {success:true,message: getUserRecord.data}
          }else{
            return {success:false,message: getUserRecord.data}
          }
    } catch (error) {
        if(error && error.code=='ECONNREFUSED'){
            return {success:false,message:msg[0].MSG000,status:msg[0].status}
        }
        else{
            return error
        }
    }
}

let checkTFAAgainstSecretkey = async (params) => {
    try {
        var postdata = {
            database: 'user',
            model: 'users_v2',
            docType: 1,
            query: {'userSecretkey':params.userSecretkey,'TFAreset.email_verified':false}
        };
        let readData = await invoke.makeHttpCall("post", "readData", postdata);
        if (readData && readData.data.length > 0) {
            return { success: true, message: readData.data }
        } else {
            return { success: false, message: 'Error while fetching details!' }
        }
        
    } catch (error) {
        return false
    }
}


let hitperday=async(params)=>{
    try {
        var today_date = moment().format('YYYY-MM-DD')
        var postdata = {
            database:'user',
            model: 'users_v2',
            docType: 1,
            query:[
                {$match:{username:params.user_name }},
                { $addFields: { login_detail1: { $substr: ["$TFAreset.expire_time", 0, 10] } } },
                { $match: { "login_detail1": { $eq: today_date } } },
                {$project:{_id:0,TFAreset:1}}
              ]
          };
          let getUserRecord = await invoke.makeHttpCall("post", "aggregateData", postdata);
          if(getUserRecord && getUserRecord.data){
            return {success:true,message: getUserRecord.data}
          }else{
            return {success:false,message: getUserRecord.data}
          }
    } catch (error) {
        if(error && error.code=='ECONNREFUSED'){
            return {success:false,message:msg[0].MSG000,status:msg[0].status}
        }
        else{
            return error
        }
    }
}
let getBatchNameDtl = async (batchIds,courseIds) => {
    try {
        var postdata1 = {
            database: 'course',
            model: 'batch_details',
            docType: 1,
            query: [
                { $match: {"course_details.id": {$in: courseIds},"batchid":{$in: batchIds }}},
                { $unwind: "$course_details"},
                { $match: {"course_details.id": {$in: courseIds} }},
                { $project: { _id: 0,batchid:1,batchname: 1,courseId:"$course_details.id",courseName: "$course_details.name" }}
            ]
        };
        let getBatchNameRes = await invoke.makeHttpCall("post", "aggregateData", postdata1);
        if (getBatchNameRes && getBatchNameRes.data && getBatchNameRes.data.length>0) {
            return{success:true, data:getBatchNameRes.data}
        }else{
            return{success:false, data:[]}
        }
    } catch (error) {
        if (error && error.code == 'ECONNREFUSED') {
            return { success: false, message: msg[0].MSG000, status: msg[0].status }
        }
        else {
            return error
        }
    }
}

let dowloadCertificate = async (params) => {
    try {
        var postdata1 = {
            database: 'user',
            model: 'user_certificate',
            docType: 1,
            query: {
                "filter": {
                    "userId": params.user_id,
                    "batchId": params.batchId,
                    "courseId": params.courseId
                },
                "update": {
                    "$set": { "isDownloaded": true }
                }
            }
            
        };
        let getBatchNameRes = await invoke.makeHttpCall("post", "insert", postdata1);
        if (getBatchNameRes && getBatchNameRes.data) {
            return{success:true, message:'Certificate downloaded Successfully'}
        }else{
            return{success:false, message:'Certificate failed to download'}
        }
    } catch (error) {
        if (error && error.code == 'ECONNREFUSED') {
            return { success: false, message: msg[0].MSG000, status: msg[0].status }
        }
        else {
            return error
        }
    }
}

module.exports = {
    registration,
    getOtp,
    findRecord,
    registeruser,
    linkexpired,
    deleteuserqualification,
    updateOtp,
    updateprofile,
    suggestion,
    findRecordEmail,
    updateRecord,
    updateUserProfile,
    insertProfileDtl,
    getProfileData,
    profileValidation,
    getUserName,
    insertOpt,
    getUserDtl,
    getMobileNumber,
    updateUserRecord,
    updateMobile,
    verifyPassword,
    resendOtp,
    forgotpasswordlink,
    findRecordForgotPassword,
    updateforgotpasswordlink,
    findRecordUsername,
    chekOtpValidation,
    bulkregistrationkaushalya,
    nodebbregistration_migration,
    updateForumUserPassword,
    bulkregistrationlxp,
    nodebb_check_mongo,
    portalregistration,
    // nodebb_registration,
    check_exist_data,
    addBulkUserUploadExcel,
    check_portal_data,
    storehashpassword,
    registerinportal,
    resetpasswordinportal,
    checkNotificationStatus,
    getOrganizationDetails,
    getUserDetails,
    getBulkOrganizationDetails,
    bulkuserportalsync,
    expiretimer,
    getuserRecordbasedonSecretKey,
    expiretimerDay,
    getCollegeName,
    gethierarchyCollegeName,
    checkEmailAgainstSecretkey,
    getOrgType,
    TFAresetlink,
    TFAexpiretimer,
    updateTFAlink,
    TFAexpiretimerDay,
    checkTFAAgainstSecretkey,
    hitperday,
    getBatchNameDtl,
    dowloadCertificate
  };